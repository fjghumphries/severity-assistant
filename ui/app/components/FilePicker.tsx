import React, { useRef } from "react";

import { Button } from "@dynatrace/strato-components/buttons";

interface Props {
  label: string;
  disabled?: boolean;
  /** Called with the chosen file, or undefined when the dialog was cancelled. */
  onFile: (file: File | undefined) => void;
}

/** A button that opens a JSON file dialog. The input is cleared after each pick so choosing the same
 * file again still fires a change. */
export const FilePicker = ({ label, disabled, onFile }: Props) => {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept=".json,application/json"
        style={{ display: "none" }}
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <Button
        variant="emphasized"
        disabled={disabled}
        onClick={() => ref.current?.click()}
      >
        {label}
      </Button>
    </>
  );
};
