import { FieldError, Input, useFieldAria } from '@overline-zebar/ui';
import { isValidWebSocketUri } from '@overline-zebar/config';
import React, { useState, useEffect, useRef } from 'react';
import { useDebounce } from 'use-debounce';

interface WebSocketUriInputProps
  extends Omit<React.ComponentProps<typeof Input>, 'onChange' | 'value'> {
  value: string;
  onChange: (next: string) => void;
  debounceMs?: number;
}

export function WebSocketUriInput({
  value,
  onChange,
  debounceMs = 500,
  ...props
}: WebSocketUriInputProps) {
  const [internalValue, setInternalValue] = useState(value);
  const [debouncedValue] = useDebounce(internalValue, debounceMs);
  const draft = internalValue.trim();
  const errorMessage =
    internalValue !== '' && !isValidWebSocketUri(draft)
      ? 'Enter a ws:// or wss:// address'
      : null;

  const latestRef = useRef({ draft, value, onChange });
  latestRef.current = { draft, value, onChange };

  useEffect(() => {
    if (internalValue !== value && errorMessage === null) {
      setInternalValue(value);
    }
  }, [value]);

  useEffect(() => {
    if (isValidWebSocketUri(draft) && draft !== value) {
      onChange(draft);
    }
  }, [debouncedValue]);

  useEffect(() => {
    return () => {
      const { draft: latest, value: latestValue } = latestRef.current;
      if (isValidWebSocketUri(latest) && latest !== latestValue) {
        latestRef.current.onChange(latest);
      }
    };
  }, []);

  const handleBlur = () => {
    if (errorMessage !== null || draft === '') {
      setInternalValue(value);
      return;
    }
    if (draft !== value) {
      onChange(draft);
    }
  };

  const { errorId, aria } = useFieldAria(errorMessage);

  return (
    <>
      <Input
        {...props}
        type="text"
        {...aria}
        value={internalValue}
        onChange={(e) => setInternalValue(e.target.value)}
        onBlur={handleBlur}
      />
      {errorMessage && <FieldError id={errorId}>{errorMessage}</FieldError>}
    </>
  );
}
