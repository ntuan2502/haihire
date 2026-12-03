"use client";

import { useCallback, useState } from "react";
import { focusFirstInvalidField } from "@/components/shared/field-error";
import {
  getApiErrorMessage,
  mapApiFieldErrors,
  type AppErrorSource,
  type MapApiFieldErrorsOptions,
} from "@/lib/api-error";

export interface UseFormErrorsFocusConfig<TField extends string> {
  order?: readonly TField[];
  idMap?: Partial<Record<TField, string>>;
}

export type ApplyApiErrorOptions<TField extends string> =
  MapApiFieldErrorsOptions<TField> & {
    fallbackKey?: string;
    order?: readonly TField[];
    idMap?: Partial<Record<TField, string>>;
    setFormErrorOnUnmapped?: boolean;
  };

/**
 * Shared form validation & API field-error state hook with automatic focus
 * management and coordinated field/banner clearing.
 */
export function useFormErrors<TField extends string = string>(
  defaultFocus?: UseFormErrorsFocusConfig<TField>,
) {
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<TField, string>>
  >({});
  const [formError, setFormError] = useState<string | null>(null);

  const focusErrors = useCallback(
    (
      errors: Partial<Record<TField, string>>,
      override?: UseFormErrorsFocusConfig<TField>,
    ) => {
      const order = override?.order ?? defaultFocus?.order;
      const idMap = override?.idMap ?? defaultFocus?.idMap;
      if (order && idMap) {
        focusFirstInvalidField(order, errors, idMap);
      }
    },
    [defaultFocus?.order, defaultFocus?.idMap],
  );

  const clearFieldError = useCallback((field: TField) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setFormError((prev) => (prev ? null : prev));
  }, []);

  const setFieldError = useCallback((field: TField, message: string) => {
    setFieldErrors((prev) => ({ ...prev, [field]: message }));
  }, []);

  const clearAllErrors = useCallback(() => {
    setFieldErrors({});
    setFormError(null);
  }, []);

  const applyValidationErrors = useCallback(
    (
      errors: Partial<Record<TField, string>>,
      override?: UseFormErrorsFocusConfig<TField>,
    ): boolean => {
      if (Object.keys(errors).length === 0) return false;
      setFieldErrors(errors);
      focusErrors(errors, override);
      return true;
    },
    [focusErrors],
  );

  const applyApiError = useCallback(
    (
      err: AppErrorSource,
      options: ApplyApiErrorOptions<TField>,
    ): { hasFieldErrors: boolean; message: string | null } => {
      const {
        fallbackKey,
        order,
        idMap,
        setFormErrorOnUnmapped = true,
        ...mapOptions
      } = options;
      const apiFieldErrors = mapApiFieldErrors<TField>(err, mapOptions);
      if (Object.keys(apiFieldErrors).length > 0) {
        setFieldErrors(apiFieldErrors);
        focusErrors(apiFieldErrors, { order, idMap });
        return { hasFieldErrors: true, message: null };
      }
      const message = getApiErrorMessage(err, options.t, fallbackKey);
      if (setFormErrorOnUnmapped) {
        setFormError(message);
      }
      return { hasFieldErrors: false, message };
    },
    [focusErrors],
  );

  return {
    fieldErrors,
    setFieldErrors,
    formError,
    setFormError,
    setFieldError,
    clearFieldError,
    clearAllErrors,
    focusErrors,
    applyValidationErrors,
    applyApiError,
  };
}
