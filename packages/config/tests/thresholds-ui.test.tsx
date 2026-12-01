import './mocks/match-media';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ThresholdsInput } from '../../../widgets/config-widget/src/components/pages/widgets/main/components/ThresholdsInput';
import { useRootConfigStore } from '../src/store';

const ids = () =>
  useRootConfigStore
    .getState()
    .widgets.main.systemStatThresholds.map((t) => t.id);

describe('ThresholdsInput UI against the config store', () => {
  it('adds and removes ranges through the real component without losing ranges', async () => {
    render(<ThresholdsInput settingKey="systemStatThresholds" />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(ids()).toEqual(['stat-1', 'stat-2', 'stat-3']);

    fireEvent.click(screen.getByRole('button', { name: 'Add range' }));
    expect(ids()).toHaveLength(4);
    expect(ids()).toContain('stat-2');
    expect(ids()).toContain('stat-3');

    fireEvent.click(screen.getByRole('button', { name: 'Add range' }));
    expect(ids()).toHaveLength(5);

    fireEvent.click(screen.getByLabelText('Remove range 3'));
    expect(ids()).toHaveLength(4);

    await act(async () => {
      await Promise.resolve();
    });
    expect(ids()).toHaveLength(4);
    expect(ids()).toContain('stat-2');
    expect(ids()).toContain('stat-3');
  });
});
