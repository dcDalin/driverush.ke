/**
 * A school's liveries in the console: upload a new one from its folder, and
 * preview, publish, retire or delete the ones it has.
 *
 * Upload: staff pick the livery folder the art pipeline made
 * (`seed/fixtures/liveries/<slug>/`). The browser checks every part is
 * there, reads `livery.json` into the form (label, colours, roof board), and
 * on Upload names each file by its content, sends only what the bucket
 * lacks, and saves a draft. Nobody but staff sees a draft; Preview shows it
 * on the board, Publish makes it the school's livery for everyone.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import * as React from "react";
import { FormProvider, useForm } from "react-hook-form";
import { Link, useFetcher } from "react-router";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import { Icon } from "~/components/brand/icon";
import {
  ArrowOutIcon,
  DeleteIcon,
  FolderIcon,
  ImageIcon,
  UploadIcon,
  WarningIcon,
} from "~/components/brand/icons";
import {
  Alert,
  AlertBody,
  AlertDescription,
  AlertTitle,
} from "~/components/ui/alert";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { InputField } from "~/components/ui/forms/client";
import { Input } from "~/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "~/components/ui/item";
import { Label } from "~/components/ui/label";
import { Progress } from "~/components/ui/progress";
import type { ConsoleLivery } from "~/database/console/queries";
import {
  DEFAULT_LIVERY_META,
  type LiveryMeta,
  LiveryMetaSchema,
  planLivery,
} from "~/lib/board/livery-files";
import {
  type PickedFolder,
  readFolder,
  readMeta,
  uploadLiveryFolder,
  type UploadProgress,
} from "~/lib/console/livery-upload";
import { useConsoleSchoolPath } from "~/lib/console/use-console-school";

const LIVERY_BADGE = {
  live: "green",
  draft: "amber",
  retired: "outline",
} as const;

/** The livery has its board picture (the still the site shows). */
function hasStills(livery: ConsoleLivery) {
  const stills = livery.stills;
  return (
    typeof stills === "object" &&
    stills !== null &&
    !Array.isArray(stills) &&
    typeof stills.poster === "string"
  );
}

function day(iso: string | null) {
  return iso
    ? new Date(iso).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
}

/** The folder picker's own attributes (not in React's input types). */
const FOLDER_PICKER = { webkitdirectory: "", directory: "" } as Record<
  string,
  string
>;

type Stage =
  | { kind: "idle" }
  | { kind: "uploading"; progress: UploadProgress }
  | { kind: "saving"; uploaded: number; kept: number }
  | { kind: "failed"; message: string };

export function LiveryUploader({
  schoolId,
  action,
  onSaved,
}: {
  schoolId: string;
  /** Where the saved draft is posted: the modal's own route. */
  action: string;
  /** The draft is saved: its id, and whether its folder brought no board pictures. */
  onSaved: (saved: { liveryId: string | null; needsStills: boolean }) => void;
}) {
  const [folder, setFolder] = React.useState<PickedFolder | null>(null);
  const [stage, setStage] = React.useState<Stage>({ kind: "idle" });
  const fetcher = useFetcher<{ ok: boolean; liveryId?: string | null }>({
    key: `livery-draft:${schoolId}`,
  });
  const draftForm = React.useRef<HTMLFormElement>(null);
  const draftInput = React.useRef<HTMLInputElement>(null);
  const pickerRef = React.useRef<HTMLInputElement>(null);

  const methods = useForm<LiveryMeta>({
    resolver: zodResolver(LiveryMetaSchema) as never,
    defaultValues: DEFAULT_LIVERY_META,
  });
  const plan = React.useMemo(
    () => (folder ? planLivery([...folder.files.keys()]) : null),
    [folder],
  );

  const pick = async (list: FileList | null) => {
    const picked = readFolder(list);
    setFolder(picked);
    setStage({ kind: "idle" });
    if (picked) methods.reset(await readMeta(picked));
  };

  // The draft is saved: start again with an empty picker.
  React.useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (fetcher.data.ok) {
      setFolder(null);
      if (pickerRef.current) pickerRef.current.value = "";
      onSaved({
        liveryId: fetcher.data.liveryId ?? null,
        needsStills: !plan?.counts.stills,
      });
    }
    setStage({ kind: "idle" });
    // Once per saved draft; `onSaved` is the modal's close.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetcher.state, fetcher.data]);

  const upload = methods.handleSubmit(async (meta) => {
    if (!folder || !plan || plan.missing.length) return;
    try {
      const { getSupabaseBrowserClient } =
        await import("~/database/supabase/browser");
      const { row, uploaded, kept } = await uploadLiveryFolder({
        supabase: getSupabaseBrowserClient(),
        schoolId,
        folder,
        meta,
        onProgress: (progress) => setStage({ kind: "uploading", progress }),
      });
      setStage({ kind: "saving", uploaded, kept });
      if (draftInput.current && draftForm.current) {
        // remix-hook-form's encoding: each value JSON, so the row arrives whole.
        draftInput.current.value = JSON.stringify(row);
        await fetcher.submit(draftForm.current, { method: "POST", action });
      }
    } catch (error) {
      setStage({
        kind: "failed",
        message:
          error instanceof Error && error.message
            ? error.message
            : "The upload stopped. Check the connection and try again.",
      });
    }
  });

  const busy = stage.kind === "uploading" || stage.kind === "saving";
  const progress =
    stage.kind === "uploading" && stage.progress.total > 0
      ? Math.round((stage.progress.done / stage.progress.total) * 100)
      : stage.kind === "saving"
        ? 100
        : 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`livery-folder-${schoolId}`}>Livery folder</Label>
        <Input
          ref={pickerRef}
          id={`livery-folder-${schoolId}`}
          type="file"
          multiple
          disabled={busy}
          onChange={(e) => void pick(e.target.files)}
          {...FOLDER_PICKER}
        />
      </div>

      {folder && plan ? (
        plan.missing.length ? (
          <Alert variant="error" icon={WarningIcon}>
            <AlertBody>
              <AlertTitle>This folder is not a whole livery</AlertTitle>
              <AlertDescription>
                Missing: {plan.missing.join(", ")}.
              </AlertDescription>
            </AlertBody>
          </Alert>
        ) : (
          <Alert variant="ok" icon={FolderIcon}>
            <AlertBody>
              <AlertTitle>{folder.name || "Folder"} is ready</AlertTitle>
              <AlertDescription>
                {plan.counts.cars} cars, roof board, banner, posters and marks
                {plan.counts.thumbs
                  ? `, ${plan.counts.thumbs} car pictures`
                  : ""}
                {plan.counts.stills ? `, ${plan.counts.stills} stills` : ""}.
                {plan.hasMeta
                  ? " Colours read from livery.json."
                  : " No livery.json: check the colours below."}
              </AlertDescription>
            </AlertBody>
          </Alert>
        )
      ) : null}

      {folder && plan && !plan.missing.length ? (
        <FormProvider {...methods}>
          <form
            onSubmit={(e) => void upload(e)}
            noValidate
            className="grid gap-3 sm:grid-cols-2"
          >
            <InputField
              name="label"
              label="Name"
              className="sm:col-span-2"
              disabled={busy}
              inputProps={{
                placeholder: "Fitted per vehicle, November 2026",
              }}
            />
            <InputField
              name="base"
              label="Body colour"
              disabled={busy}
              inputProps={{ placeholder: "#f6f6f3" }}
            />
            <InputField
              name="rail.gold"
              label="Classroom rail"
              disabled={busy}
              inputProps={{ placeholder: "#f4a20c" }}
            />
            <InputField
              name="rail.red"
              label="Rail stripes"
              disabled={busy}
              inputProps={{ placeholder: "#e3271b" }}
            />
            {/* Only a livery whose cars wear a roof board: a ride-hailing
                partner's, and some schools', have none. */}
            {plan?.roofBoard ? (
              <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-4">
                <InputField
                  name="topBoard.edge"
                  label="Roof board edge"
                  disabled={busy}
                  inputProps={{ placeholder: "#e3271b" }}
                />
                <InputField
                  name="topBoard.width"
                  label="Roof board width (m)"
                  disabled={busy}
                  inputProps={{ inputMode: "decimal" }}
                />
                <InputField
                  name="topBoard.height"
                  label="Height (m)"
                  disabled={busy}
                  inputProps={{ inputMode: "decimal" }}
                />
                <InputField
                  name="topBoard.cut"
                  label="Corner cut"
                  disabled={busy}
                  inputProps={{ inputMode: "decimal" }}
                />
              </div>
            ) : (
              <p className="m-0 text-[13px] text-ink-3 sm:col-span-2">
                No roof board in this folder: its cars wear none.
              </p>
            )}
            {stage.kind === "uploading" || stage.kind === "saving" ? (
              <div
                className="flex flex-col gap-1.5 sm:col-span-2"
                aria-live="polite"
              >
                <Progress value={progress} aria-label="Upload progress" />
                <p className="m-0 text-[13px] text-ink-3">
                  {stage.kind === "saving"
                    ? `Saving the draft (${stage.uploaded} sent, ${stage.kept} already stored).`
                    : `${stage.progress.done} of ${stage.progress.total} files: ${stage.progress.uploaded} sent, ${stage.progress.kept} already stored.`}
                </p>
              </div>
            ) : null}
            {stage.kind === "failed" ? (
              <Alert
                variant="error"
                icon={WarningIcon}
                className="sm:col-span-2"
              >
                <AlertBody>
                  <AlertTitle>Not uploaded</AlertTitle>
                  <AlertDescription>{stage.message}</AlertDescription>
                </AlertBody>
              </Alert>
            ) : null}
            <Button
              type="submit"
              variant="rush"
              className="self-start"
              isLoading={busy}
            >
              <Icon icon={UploadIcon} size={18} />
              Upload as a draft
            </Button>
          </form>
        </FormProvider>
      ) : null}

      <fetcher.Form ref={draftForm} method="post" action={action} hidden>
        <HoneypotInputs />
        <input type="hidden" name="intent" value="save-livery-draft" />
        <input ref={draftInput} type="hidden" name="draft" defaultValue="" />
      </fetcher.Form>
    </div>
  );
}

function LiveryRow({
  livery,
  first,
  schoolId,
}: {
  livery: ConsoleLivery;
  first: boolean;
  schoolId: string;
}) {
  const consoleSchoolPath = useConsoleSchoolPath();
  // Each change asks first, in a modal route over this list.
  const ask = (verb: "publish" | "retire" | "delete") =>
    consoleSchoolPath(schoolId, `livery/${livery.id}/${verb}`);
  return (
    <Item
      className={
        first ? "rounded-none" : "rounded-none border-t border-line-soft"
      }
    >
      <ItemContent>
        <ItemTitle className="flex flex-wrap items-center gap-2">
          <Badge variant={LIVERY_BADGE[livery.status]}>{livery.status}</Badge>
          {livery.label}
        </ItemTitle>
        <ItemDescription>
          Uploaded {day(livery.created_at)}
          {livery.published_at && livery.status !== "draft"
            ? ` · published ${day(livery.published_at)}`
            : ""}
          {hasStills(livery) ? "" : " · no board pictures yet"}
        </ItemDescription>
      </ItemContent>
      {/* On a phone the actions get their own line, so the name keeps the
          width; "Preview" (a ghost button) lines up with the words. */}
      <ItemActions className="flex-wrap justify-end max-sm:-ml-3.5 max-sm:w-full max-sm:justify-start">
        <Button size="sm" variant="ghost" asChild>
          <Link
            to={`/model-town-board/play?livery=${livery.id}`}
            target="_blank"
          >
            Preview
            <Icon icon={ArrowOutIcon} size={14} />
          </Link>
        </Button>
        {/* The 3D board in this livery: the site's picture of the board,
            taken (again) in this browser (`livery-stills.tsx`). */}
        <Button
          size="sm"
          variant={hasStills(livery) ? "ghost" : "paper"}
          asChild
        >
          <Link
            to={consoleSchoolPath(schoolId, `livery/${livery.id}/stills`)}
            preventScrollReset
          >
            <Icon icon={ImageIcon} size={14} />
            {hasStills(livery) ? "Retake pictures" : "Board pictures"}
          </Link>
        </Button>
        {livery.status !== "live" ? (
          <Button size="sm" variant="paper" asChild>
            <Link to={ask("publish")} preventScrollReset>
              Publish
            </Link>
          </Button>
        ) : (
          <Button size="sm" variant="ghost" asChild>
            <Link to={ask("retire")} preventScrollReset>
              Retire
            </Link>
          </Button>
        )}
        {livery.status !== "live" ? (
          <Button size="icon-sm" variant="ghost" asChild>
            <Link
              to={ask("delete")}
              preventScrollReset
              aria-label={`Delete ${livery.label}`}
            >
              <Icon icon={DeleteIcon} size={16} />
            </Link>
          </Button>
        ) : null}
      </ItemActions>
    </Item>
  );
}

export function LiveryList({
  liveries,
  schoolId,
}: {
  liveries: ConsoleLivery[];
  schoolId: string;
}) {
  if (liveries.length === 0) {
    return (
      <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-8 text-center text-[14px] text-ink-3">
        No livery yet. Upload the school's folder to start.
      </p>
    );
  }
  return (
    <ItemGroup className="overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_3px_0_0_var(--color-paper-lip)]">
      {liveries.map((livery, i) => (
        <LiveryRow
          key={livery.id}
          livery={livery}
          first={i === 0}
          schoolId={schoolId}
        />
      ))}
    </ItemGroup>
  );
}
