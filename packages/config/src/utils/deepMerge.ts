export function isObject(item: unknown): item is Record<string, unknown> {
  return !!(item && typeof item === 'object' && !Array.isArray(item));
}

export function deepMerge<T extends object>(target: T, source: Partial<T>): T {
  const result: T = { ...target };

  for (const key in source) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      const sourceValue = source[key as keyof T];
      const targetValue = target[key as keyof T];

      if (Array.isArray(targetValue) && Array.isArray(sourceValue)) {
        const mergedArray: unknown[] = [];
        sourceValue.forEach((sourceItem) => {
          if (
            isObject(sourceItem) &&
            'id' in sourceItem &&
            typeof sourceItem.id === 'string'
          ) {
            const targetItem = targetValue.find(
              (targetItem) =>
                isObject(targetItem) &&
                'id' in targetItem &&
                targetItem.id === sourceItem.id
            );
            if (isObject(targetItem)) {
              mergedArray.push(deepMerge(targetItem, sourceItem));
            } else {
              mergedArray.push(sourceItem);
            }
          } else {
            mergedArray.push(sourceItem);
          }
        });
        result[key as keyof T] = mergedArray as T[keyof T];
      } else if (isObject(targetValue) && isObject(sourceValue)) {
        result[key as keyof T] = deepMerge(
          targetValue as Record<string, unknown>,
          sourceValue as Partial<Record<string, unknown>>
        ) as T[keyof T];
      } else if (sourceValue !== undefined) {
        // Do not overwrite with undefined values
        result[key as keyof T] = sourceValue;
      }
    }
  }

  return result;
}
