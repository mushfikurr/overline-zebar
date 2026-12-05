import './mocks/match-media';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import {
  FieldDescription,
  FieldInput,
  FieldTitle,
  FormField,
} from '../../../packages/ui/src/components/form-field';
import { WebSocketUriInput } from '../../../widgets/config-widget/src/components/WebSocketUriInput';

afterEach(() => {
  cleanup();
});

function renderUriField(onChange: (next: string) => void) {
  function Harness() {
    const [value, setValue] = useState('ws://localhost:6123');
    const commit = (next: string) => {
      onChange(next);
      setValue(next);
    };
    return (
      <FormField>
        <FieldTitle>Zebar WebSocket URI</FieldTitle>
        <FieldInput>
          <WebSocketUriInput
            placeholder="WebSocket URI"
            value={value}
            onChange={commit}
            debounceMs={0}
          />
        </FieldInput>
        <FieldDescription>Address of the Zebar service.</FieldDescription>
      </FormField>
    );
  }
  render(<Harness />);
  return screen.getByPlaceholderText('WebSocket URI');
}

describe('WebSocketUriInput', () => {
  it('flags an invalid draft as an alert without committing it', () => {
    const commit = vi.fn();
    const input = renderUriField(commit);

    fireEvent.change(input, { target: { value: 'ws:' } });

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe('Enter a ws:// or wss:// address');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(commit).not.toHaveBeenCalled();
  });

  it('clears the alert and commits once the draft becomes a valid URI', async () => {
    const commit = vi.fn();
    const input = renderUriField(commit);

    fireEvent.change(input, { target: { value: 'ws:' } });
    expect(screen.getByRole('alert')).toBeTruthy();

    fireEvent.change(input, { target: { value: 'ws://localhost:6124' } });
    expect(screen.queryByRole('alert')).toBeNull();

    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });

    expect(commit).toHaveBeenCalledWith('ws://localhost:6124');
  });

  it('restores the saved value on blur of an invalid draft without committing', () => {
    const commit = vi.fn();
    const input = renderUriField(commit);

    fireEvent.change(input, { target: { value: 'ws:' } });
    fireEvent.blur(input);

    expect((input as HTMLInputElement).value).toBe('ws://localhost:6123');
    expect(commit).not.toHaveBeenCalled();
  });

  it('does not flag an empty draft as an error', () => {
    const commit = vi.fn();
    const input = renderUriField(commit);

    fireEvent.change(input, { target: { value: '' } });

    expect(screen.queryByRole('alert')).toBeNull();
    expect(commit).not.toHaveBeenCalled();
  });

  it('restores the saved value on blur of an empty draft without committing', () => {
    const commit = vi.fn();
    const input = renderUriField(commit);

    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);

    expect((input as HTMLInputElement).value).toBe('ws://localhost:6123');
    expect(commit).not.toHaveBeenCalled();
  });
});
