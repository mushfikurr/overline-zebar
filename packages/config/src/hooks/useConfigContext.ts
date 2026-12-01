import { shallow } from 'zustand/shallow';
import { useStoreWithEqualityFn } from 'zustand/traditional';
import { RootConfig } from '../types';
import { useRootConfigStore, stateData } from '../store';

export function useConfigState(): RootConfig {
  return useStoreWithEqualityFn(useRootConfigStore, stateData, shallow);
}
