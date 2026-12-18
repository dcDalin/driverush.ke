/**
 * The `payments` function's routes wired to the database and Paystack
 * (owner, 2026-12-09). No Deno globals here: index.ts serves it, and the
 * route tests (`test/support/payments-function.ts`) run the very same
 * wiring in Node against the local database and a stubbed Paystack.
 *
 * Clients are typed by the generated `Database`: the service role reaches
 * only service-role functions and the few rows no client may touch; a
 * caller's own calls go through a client carrying their session (RLS and
 * each function's checks decide).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { JobsRequest, JobsResult } from "../_shared/contracts/payments.ts";
import type { Database, Json } from "../_shared/database.types.ts";
import type { PaymentsEnv } from "../_shared/deno/env.ts";
import { confirmPayment } from "../_shared/payments/confirm.ts";
import {
  createRefund,
  createSubaccount,
  fetchSubaccount,
  initializeTransaction,
  listSubaccounts,
  paystackBase,
  type PaystackConfig,
  refundProcessed,
  updateSubaccount,
  verifyTransaction,
} from "../_shared/paystack/client.ts";
import {
  bankStatus,
  type Caller,
  type ChangeDeps,
  checkout,
  Refused,
  refund,
  requestBank,
  reviewBank,
  setBank,
  type StartedCheckout,
  syncSplit,
} from "./changes.ts";
import type { Deps } from "./handler.ts";
import { toJson } from "./json.ts";
import {
  checkRun,
  dailyRun,
  queueRun,
  type JobDeps,
  reconcile,
  syncPaystack,
} from "./jobs.ts";
import type { SyncDeps } from "./paystack-sync.ts";
import { confirmMine, type MyPayment } from "./return-page.ts";
import { paystackWebhook } from "./webhook.ts";

type Db = SupabaseClient<Database>;
type DbError = { message: string; code?: string };

const NO_SESSION = { persistSession: false, autoRefreshToken: false };

/** A database refusal, as the site's `reasonFor` reads it. */
const refusedBy = (error: DbError) =>
  new Refused({
    message: error.message.slice(0, 500),
    ...(error.code ? { code: error.code } : {}),
  });

/** The result's data, or the refusal thrown. */
function orRefused<T>(result: { data: T; error: DbError | null }): T {
  if (result.error) throw refusedBy(result.error);
  return result.data;
}

export type Wiring = {
  /** Paystack's fetch (tests stub it); the platform's otherwise. */
  fetch?: typeof fetch;
  log?: (line: string) => void;
};

export function buildRoutes(env: PaymentsEnv, wiring: Wiring = {}): Deps {
  const log = wiring.log ?? ((line: string) => console.error(line));
  const db: Db = createClient<Database>(
    env.SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: NO_SESSION },
  );
  const asSession = (token: string): Db =>
    createClient<Database>(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
      auth: NO_SESSION,
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
  const paystack: PaystackConfig = {
    secretKey: env.PAYSTACK_SECRET_KEY,
    base: paystackBase(env.PAYSTACK_API_BASE),
    ...(wiring.fetch ? { fetch: wiring.fetch } : {}),
  };

  // The schools' subaccounts on Paystack (paystack-sync.ts), with the
  // service role.
  const sync: Omit<SyncDeps, "log" | "now"> = {
    paystack: {
      fetch: (code) => fetchSubaccount(paystack, code),
      update: (code, details) => updateSubaccount(paystack, code, details),
      list: () => listSubaccounts(paystack),
    },
    db: {
      expected: async (schoolId) => {
        const { data, error } = await db.rpc(
          "paystack_expected",
          schoolId ? { p_school_id: schoolId } : {},
        );
        if (error) throw new Error(`paystack_expected: ${error.message}`);
        return data ?? [];
      },
      record: async (state) => {
        const { error } = await db.rpc("record_paystack_state", {
          p_code: state.code,
          ...(state.percent === null ? {} : { p_percent: state.percent }),
          ...(state.active === null ? {} : { p_active: state.active }),
          ...(state.verified === null ? {} : { p_verified: state.verified }),
          ...(state.appliedHash === null
            ? {}
            : { p_applied_hash: state.appliedHash }),
          p_fixed: state.fixed,
          ...(state.error === null ? {} : { p_error: state.error }),
        });
        if (error) throw new Error(`record_paystack_state: ${error.message}`);
      },
      adopt: async (schoolId, code) => {
        const { data, error } = await db.rpc("record_school_subaccount", {
          p_school_id: schoolId,
          p_code: code,
          p_source: "found",
        });
        if (error) {
          throw new Error(`record_school_subaccount: ${error.message}`);
        }
        return data === true;
      },
      requested: async () => {
        const { data, error } = await db.rpc("paystack_sync_requested");
        if (error) {
          throw new Error(`paystack_sync_requested: ${error.message}`);
        }
        return data ?? [];
      },
      done: async (schoolId, requestedAt) => {
        const { error } = await db.rpc("paystack_sync_done", {
          p_school_id: schoolId,
          p_requested_at: requestedAt,
        });
        if (error) throw new Error(`paystack_sync_done: ${error.message}`);
      },
    },
  };

  const jobDeps: JobDeps = {
    paystack,
    sync,
    claimChecks: async (limit) => {
      const { data, error } = await db.rpc("claim_payment_checks", {
        p_limit: limit,
      });
      if (error) throw new Error(`claim_payment_checks: ${error.message}`);
      return data ?? [];
    },
    settle: async ({ reference, amountKes, feeKes, raw }) => {
      const { error } = await db.rpc("settle_payment", {
        p_reference: reference,
        p_amount_kes: amountKes,
        p_fee_kes: feeKes,
        p_raw: raw,
      });
      return error ? error.message : null;
    },
    fail: async (reference, raw) => {
      const { error } = await db.rpc("fail_payment", {
        p_reference: reference,
        p_raw: raw,
      });
      if (error) throw new Error(`fail_payment: ${error.message}`);
    },
    startRun: async () => {
      const { data, error } = await db.rpc("start_paystack_run");
      if (error) throw new Error(`start_paystack_run: ${error.message}`);
      return data ?? null;
    },
    claimJobs: async (batch) => {
      const { data, error } = await db.rpc("claim_paystack_jobs", {
        p_batch: batch,
      });
      if (error) throw new Error(`claim_paystack_jobs: ${error.message}`);
      return (data ?? []).map((j) => ({
        msgId: j.msg_id,
        runId: j.run_id,
        unit: j.unit === "payments" ? "payments" : "payouts",
        schoolId: j.school_id,
        subaccount: j.subaccount,
        subaccountNumber: j.subaccount_number,
        from: j.window_from,
        to: j.window_to,
      }));
    },
    finishJob: async (job, outcome) => {
      const { error } = await db.rpc("finish_paystack_job", {
        p_msg_id: job.msgId,
        p_run_id: job.runId,
        p_unit: job.unit,
        p_outcome: toJson(outcome),
        ...(job.from ? { p_from: job.from } : {}),
        ...(job.to ? { p_to: job.to } : {}),
      });
      if (error) throw new Error(`finish_paystack_job: ${error.message}`);
    },
    continueQueue: async () => {
      const { data, error } = await db.rpc("continue_paystack_queue");
      if (error) throw new Error(`continue_paystack_queue: ${error.message}`);
      return data ?? false;
    },
    rememberNumber: async (code, number) => {
      const { error } = await db.rpc("remember_subaccount_number", {
        p_code: code,
        p_number: number,
      });
      if (error)
        throw new Error(`remember_subaccount_number: ${error.message}`);
    },
    settlementsElsewhere: async (ids, schoolId) => {
      const { data, error } = await db.rpc("settlements_elsewhere", {
        p_ids: ids,
        ...(schoolId ? { p_school_id: schoolId } : {}),
      });
      if (error) throw new Error(`settlements_elsewhere: ${error.message}`);
      return data ?? [];
    },
    recordedSettlements: async (ids) => {
      const { data, error } = await db.rpc("recorded_settlements", {
        p_ids: ids,
      });
      if (error) throw new Error(`recorded_settlements: ${error.message}`);
      return data ?? [];
    },
    recordSettlement: async (record) => {
      const { error } = await db.rpc("ledger_record_settlement", {
        p_paystack_id: record.paystackId,
        p_subaccount_code: record.subaccount,
        p_amount_kes: record.amountKes,
        p_fees_kes: record.feesKes,
        p_settled_on: record.settledOn,
        p_status: record.status,
        p_payment_refs: record.paymentRefs,
        p_raw: record.raw,
      });
      return error ? error.message : null;
    },
    replaceBanks: async (banks) => {
      const { data, error } = await db.rpc("replace_paystack_banks", {
        p_banks: banks,
      });
      if (error) throw new Error(`replace_paystack_banks: ${error.message}`);
      return data ?? 0;
    },
    now: () => Date.now(),
    log,
  };

  const refundPayment = async (reference: string, raw: Json) => {
    const { error } = await db.rpc("refund_payment", {
      p_reference: reference,
      p_raw: raw,
    });
    return error ? error.message : null;
  };

  const confirm = (reference: string) =>
    confirmPayment(reference, {
      verify: (ref) => verifyTransaction(paystack, ref),
      settle: jobDeps.settle,
      fail: jobDeps.fail,
    });

  /** The payment's status, read with the learner's session (their own only). */
  const myPayment = async (
    token: string,
    reference: string,
  ): Promise<MyPayment> => {
    const { data, error } = await asSession(token)
      .from("payments")
      .select("status")
      .eq("provider", "paystack")
      .eq("provider_ref", reference)
      .maybeSingle();
    // PostgREST refuses a session it cannot verify (expired, forged), and a
    // key that is no one's session has no grant on payments (42501).
    if (error) {
      if (/JWT|PGRST30|42501/.test(`${error.code} ${error.message}`)) {
        return "unauthorised";
      }
      throw new Error(`payments read: ${error.message}`);
    }
    return data;
  };

  const changeDeps = (token: string, caller: Caller): ChangeDeps => {
    const them = asSession(token);
    return {
      siteUrl: env.SITE_URL,
      paystack: {
        initialize: (input) => initializeTransaction(paystack, input),
        createSubaccount: (input) => createSubaccount(paystack, input),
        fetchSubaccount: (code) => fetchSubaccount(paystack, code),
        refund: (reference) => createRefund(paystack, reference),
      },
      sync,
      asCaller: {
        startCheckout: async (input) => {
          const rows = orRefused(
            await them.rpc("start_pass_checkout", {
              p_plan_code: input.plan,
              ...(input.plan === "school_pass"
                ? {
                    p_link_id: input.linkId || undefined,
                    p_school_code: input.schoolCode || undefined,
                    p_branch_id: input.branchId || undefined,
                  }
                : {}),
            }),
          );
          const row: StartedCheckout | undefined = rows?.[0];
          if (!row) throw refusedBy({ message: "not_found" });
          return row;
        },
        schoolRole: async (schoolId) => {
          const row = orRefused(
            await them
              .from("school_members")
              .select("role")
              .eq("school_id", schoolId)
              .eq("user_id", caller.userId)
              .maybeSingle(),
          );
          return row?.role ?? null;
        },
        setSchoolPayments: async (input) =>
          orRefused(
            await them.rpc("admin_set_school_payments", {
              p_school_id: input.schoolId,
              p_code: input.code,
              p_subaccount_code: input.subaccountCode,
              p_bank_label: input.bankLabel,
              p_account_name: input.accountName,
              p_is_active: true,
            }),
          ),
        reviewBank: async (input) =>
          orRefused(
            await them.rpc("admin_review_bank", {
              p_school_id: input.schoolId,
              p_approve: input.approve,
              p_note: input.note ?? "",
            }),
          ),
        refundReference: async (paymentId) =>
          orRefused(
            await them.rpc("admin_refund_reference", {
              p_payment_id: paymentId,
            }),
          ),
        bankCodeOf: async (schoolId, which) => {
          const row = orRefused(
            await them
              .from("school_payment_settings")
              .select("paystack_subaccount_code, pending_subaccount_code")
              .eq("school_id", schoolId)
              .maybeSingle(),
          );
          return which === "live"
            ? (row?.paystack_subaccount_code ?? null)
            : (row?.pending_subaccount_code ?? null);
        },
      },
      service: {
        banks: async () => {
          const { data, error } = await db
            .from("paystack_banks")
            .select("code, name");
          if (error) throw new Error(`paystack_banks: ${error.message}`);
          return data ?? [];
        },
        schoolDetails: async (schoolId) => {
          const { data, error } = await db.rpc("paystack_school_details", {
            p_school_id: schoolId,
          });
          const row = data?.[0];
          if (error || !row) {
            throw new Error(
              `paystack_school_details: ${error?.message ?? "no school"}`,
            );
          }
          return row;
        },
        recordSubaccount: async (input) => {
          const { error } = await db.rpc("record_school_subaccount", {
            p_school_id: input.schoolId,
            p_code: input.code,
            p_source: input.source,
            p_by: input.by,
          });
          if (error) {
            throw new Error(`record_school_subaccount: ${error.message}`);
          }
        },
        subaccountOf: async (schoolId) => {
          const { data, error } = await db
            .from("school_payment_settings")
            .select("paystack_subaccount_code, is_active")
            .eq("school_id", schoolId)
            .maybeSingle();
          if (error)
            throw new Error(`school_payment_settings: ${error.message}`);
          return data?.is_active
            ? (data.paystack_subaccount_code ?? null)
            : null;
        },
        shareOf: async (reference) => {
          const { data, error } = await db
            .from("payments")
            .select("driverush_share_kes")
            .eq("provider", "paystack")
            .eq("provider_ref", reference)
            .single();
          if (error) throw new Error(`payments share: ${error.message}`);
          return data.driverush_share_kes;
        },
        recordCheckoutUrl: async (reference, url) => {
          // Only an https page is kept (`payments.checkout_url` refuses the
          // rest): the stand-in Paystack's http page is not offered again.
          if (!url.startsWith("https://")) return;
          const { error } = await db
            .from("payments")
            .update({ checkout_url: url })
            .eq("provider", "paystack")
            .eq("provider_ref", reference)
            .eq("status", "pending");
          if (error) log(`[payments] checkout url not kept: ${error.message}`);
        },
        failPayment: async (reference, raw) => {
          const { error } = await db.rpc("fail_payment", {
            p_reference: reference,
            p_raw: raw,
          });
          if (error) throw new Error(`fail_payment: ${error.message}`);
        },
        bankSendBlocked: async (schoolId) => {
          const { data, error } = await db.rpc("school_bank_send_blocked", {
            p_school_id: schoolId,
          });
          if (error)
            throw new Error(`school_bank_send_blocked: ${error.message}`);
          return data ?? null;
        },
        requestBank: async (input) =>
          orRefused(
            await db.rpc("school_request_bank", {
              p_school_id: input.schoolId,
              p_actor: input.actorId,
              p_subaccount_code: input.subaccountCode,
              p_bank_label: input.bankLabel,
              p_account_name: input.accountName,
            }),
          ),
      },
      log,
    };
  };

  return {
    jobsSecret: env.PAYMENT_JOBS_SECRET,
    jobs: async (job: JobsRequest): Promise<JobsResult> => {
      const result =
        job.task === "reconcile"
          ? await reconcile(jobDeps)
          : job.task === "paystack"
            ? await syncPaystack(jobDeps)
            : job.task === "queue"
              ? await queueRun(jobDeps)
              : job.task === "check"
                ? await checkRun(jobDeps)
                : await dailyRun(jobDeps);
      console.log(JSON.stringify(result));
      return result;
    },
    webhook: (raw, headers) =>
      paystackWebhook(raw, headers, {
        secretKey: env.PAYSTACK_SECRET_KEY,
        confirm,
        refundProcessed: (reference) => refundProcessed(paystack, reference),
        refund: refundPayment,
        log,
      }),
    confirm: (token, { reference }) =>
      confirmMine(token, reference, {
        myPayment,
        confirm,
      }),
    caller: async (token) => {
      // Verified: the signature against the project's keys (getClaims),
      // never the token's word alone.
      const { data, error } = await asSession(token).auth.getClaims(token);
      const claims = error ? null : data?.claims;
      const sub = claims?.sub;
      if (!claims || typeof sub !== "string" || sub === "") return null;
      const role = claims["user_role"];
      return { userId: sub, role: typeof role === "string" ? role : "user" };
    },
    changes: (token, caller) => {
      const deps = changeDeps(token, caller);
      return {
        checkout: (request) => checkout(request, deps),
        requestBank: (request) => requestBank(caller, request, deps),
        setBank: (request) => setBank(caller, request, deps),
        reviewBank: (request) => reviewBank(request, deps),
        bankStatus: (request) => bankStatus(caller, request, deps),
        syncSplit: (request) => syncSplit(caller, request, deps),
        refund: (request) => refund(request, deps),
      };
    },
  };
}
