import { type ZodIssue } from 'zod';
import { cloneConfig, configActions } from '../store';
import { defaultConfig } from '../defaults/default-config';
import { RootConfigSchema } from '../zod-types';
import { useConfigState } from './useConfigContext';

const MAX_SHOWN_ISSUES = 3;

function formatValidationIssues(issues: ZodIssue[]): string[] {
  const described = issues.slice(0, MAX_SHOWN_ISSUES).map((issue) => {
    const path = issue.path.join('.');
    return path ? `${path}: ${issue.message}` : issue.message;
  });
  const remaining = issues.length - described.length;
  if (remaining > 0) {
    described.push(`and ${remaining} more`);
  }
  return described;
}

export function useManageRootConfig() {
  const state = useConfigState();

  const resetConfig = () => {
    configActions.replaceConfig(cloneConfig(defaultConfig));
  };

  const exportConfig = () => {
    return JSON.stringify(state, null, 2);
  };

  const importConfig = (jsonString: string) => {
    try {
      const parsed = JSON.parse(jsonString);
      const validationResult = RootConfigSchema.safeParse(parsed);
      if (validationResult.success) {
        configActions.replaceConfig(
          cloneConfig(validationResult.data as typeof defaultConfig)
        );
        return { success: true } as const;
      } else {
        console.error('Config validation error:', validationResult.error);
        return {
          success: false,
          error: formatValidationIssues(validationResult.error.issues),
        };
      }
    } catch (error: unknown) {
      console.error('Error parsing config file:', error);
      return {
        success: false,
        error: [
          "This file isn't valid JSON. Make sure it's a configuration file exported from this app.",
        ],
      };
    }
  };

  return { resetConfig, exportConfig, importConfig };
}
