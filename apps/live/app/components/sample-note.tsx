import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/ui/alert";

/** Says plainly that what the page shows is made up, until classes are real. */
export function SampleNote({ children }: { children?: React.ReactNode }) {
  return (
    <Alert variant="neutral">
      <div>
        <AlertTitle>Sample classes</AlertTitle>
        <AlertDescription>
          {children ??
            "Live classes are being built. These classes are examples, so you can see how it will work."}
        </AlertDescription>
      </div>
    </Alert>
  );
}
