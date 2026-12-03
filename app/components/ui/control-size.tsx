/**
 * One height scale for buttons and the fields beside them (owner,
 * 2026-12-03: "update all input fields/form elements heights to match the
 * height of buttons"). A field takes the size of the buttons in its form:
 *
 *     sm 36px · default 44px · lg 52px · xl 56px   (Button's own sizes)
 *
 * A form whose buttons are `xl` (the sign-in sheet, the pass page) says so
 * once, `<ControlSize size="xl">`, and every Input, Select and code box in
 * it follows; a single field can still pass its own size.
 */
import * as React from "react";

export type ControlSizeName = "sm" | "default" | "lg" | "xl";

const ControlSizeContext = React.createContext<ControlSizeName>("default");

export function ControlSize({
  size,
  children,
}: {
  size: ControlSizeName;
  children: React.ReactNode;
}) {
  return (
    <ControlSizeContext.Provider value={size}>
      {children}
    </ControlSizeContext.Provider>
  );
}

/** The field's own size if it has one, else its form's, else `default`. */
export function useControlSize(own?: ControlSizeName): ControlSizeName {
  const fromForm = React.useContext(ControlSizeContext);
  return own ?? fromForm;
}
