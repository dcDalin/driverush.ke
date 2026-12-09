import { assertEquals } from "@std/assert";

import { confirmMine, type MyPayment } from "./return-page.ts";

function fakes(payment: MyPayment) {
  const asked: string[] = [];
  return {
    asked,
    deps: {
      myPayment: () => Promise.resolve(payment),
      confirm: (reference: string) => {
        asked.push(reference);
        return Promise.resolve({
          outcome: "waiting" as const,
          status: "ongoing",
        });
      },
    },
  };
}

Deno.test(
  "a settled or refunded payment is answered without asking Paystack",
  async () => {
    const paid = fakes({ status: "succeeded" });
    assertEquals(await confirmMine("t", "dr_a", paid.deps), {
      outcome: "paid",
    });
    const back = fakes({ status: "refunded" });
    assertEquals(await confirmMine("t", "dr_a", back.deps), {
      outcome: "refunded",
    });
    assertEquals([...paid.asked, ...back.asked], []);
  },
);

Deno.test("a pending payment asks Paystack", async () => {
  const { deps, asked } = fakes({ status: "pending" });
  assertEquals(await confirmMine("t", "dr_p", deps), { outcome: "waiting" });
  assertEquals(asked, ["dr_p"]);
});

Deno.test(
  "someone else's payment, or a refused session, asks nothing",
  async () => {
    const other = fakes(null);
    assertEquals(await confirmMine("t", "dr_o", other.deps), "not_found");
    const refused = fakes("unauthorised");
    assertEquals(await confirmMine("t", "dr_o", refused.deps), "unauthorised");
    assertEquals([...other.asked, ...refused.asked], []);
  },
);
