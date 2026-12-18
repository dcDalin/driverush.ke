/**
 * "Continue with Google": a plain form post to `/auth/google`, which starts
 * the round trip on the server (PKCE) and sends the browser to Google.
 * Google sends them back to `/auth/callback`, then on to `next`.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { GoogleIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import * as React from "react";
import { Form } from "react-router";

import { AuthDivider } from "~/components/account/auth-frame";

export function GoogleButton({
  next,
  disabled,
  divider = "or use your email",
}: {
  next: string;
  disabled?: boolean;
  divider?: string;
}) {
  const [leaving, setLeaving] = React.useState(false);
  return (
    <>
      <Form
        method="post"
        action="/auth/google"
        reloadDocument
        onSubmit={() => setLeaving(true)}
      >
        <input type="hidden" name="next" value={next} />
        <Button
          type="submit"
          variant="rush"
          size="xl"
          className="w-full"
          isLoading={leaving}
          disabled={disabled}
        >
          {!leaving && <Icon icon={GoogleIcon} size={18} />}
          Continue with Google
        </Button>
      </Form>
      <AuthDivider>{divider}</AuthDivider>
    </>
  );
}
