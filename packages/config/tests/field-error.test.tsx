import './mocks/match-media';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  FieldDescription,
  FieldInput,
  FieldTitle,
  FormField,
} from '../../../packages/ui/src/components/form-field';
import { CoordinateInput } from '../../../widgets/config-widget/src/components/CoordinateInput';

afterEach(() => {
  cleanup();
});

function renderLatitudeField() {
  render(
    <FormField>
      <FieldTitle>Location</FieldTitle>
      <FieldInput>
        <CoordinateInput
          placeholder="Latitude"
          value={null}
          onChange={() => {}}
          min={-90}
          max={90}
        />
      </FieldInput>
      <FieldDescription>Leave empty to auto-detect.</FieldDescription>
    </FormField>
  );
  return screen.getByPlaceholderText('Latitude');
}

describe('FieldError wiring between inputs and FormField', () => {
  it('shows an out-of-range alert wired to the input through aria attributes', () => {
    const input = renderLatitudeField();

    fireEvent.change(input, { target: { value: '95' } });

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe('Enter a number between -90 and 90');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-errormessage')).toBe(alert.id);
    const describedBy = input.getAttribute('aria-describedby');
    expect(describedBy).toContain(alert.id);
    expect(describedBy).toContain(
      screen.getByText('Leave empty to auto-detect.').id
    );
  });

  it('does not flag an incomplete draft as an error', () => {
    const input = renderLatitudeField();

    fireEvent.change(input, { target: { value: '95' } });
    expect(screen.getByRole('alert')).toBeTruthy();

    fireEvent.change(input, { target: { value: '-' } });

    expect(screen.queryByRole('alert')).toBeNull();
    expect(input.getAttribute('aria-invalid')).toBeNull();
  });

  it('clears the error once the value becomes valid', () => {
    const input = renderLatitudeField();

    fireEvent.change(input, { target: { value: '95' } });
    expect(screen.getByRole('alert')).toBeTruthy();

    fireEvent.change(input, { target: { value: '45' } });

    expect(screen.queryByRole('alert')).toBeNull();
    expect(input.getAttribute('aria-invalid')).toBeNull();
  });

  it('does not reference a description id when there is no description', () => {
    render(
      <FormField>
        <FieldTitle>Location</FieldTitle>
        <FieldInput>
          <CoordinateInput
            placeholder="Longitude"
            value={null}
            onChange={() => {}}
            min={-180}
            max={180}
          />
        </FieldInput>
      </FormField>
    );
    const input = screen.getByPlaceholderText('Longitude');

    fireEvent.change(input, { target: { value: '200' } });

    const alert = screen.getByRole('alert');
    expect(input.getAttribute('aria-describedby')).toBe(alert.id);
  });
});
