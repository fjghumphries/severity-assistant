import React from "react";

/** Disables every control inside it when the user may not write settings, without changing layout. */
export const WriteGuard = ({
  disabled,
  children,
}: {
  disabled: boolean;
  children: React.ReactNode;
}) => (
  <fieldset
    disabled={disabled}
    style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
  >
    {children}
  </fieldset>
);
