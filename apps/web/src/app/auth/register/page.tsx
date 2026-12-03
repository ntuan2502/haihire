"use client";

import { useState, useEffect, Suspense, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Lock,
  Mail,
  User as UserIcon,
  Eye,
  EyeOff,
  AlertCircle,
  Building2,
  Loader2,
  LogIn,
} from "lucide-react";
import { useI18n } from "@/i18n";
import { getApiErrorMessage, mapApiFieldErrors } from "@/lib/api-error";
import {
  FieldError,
  focusFirstInvalidField,
} from "@/components/shared/field-error";
import { sanitizeRedirectPath } from "@/lib/utils";
import { isValidEmail } from "@haihire/shared";

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get("redirect");
  const redirectUrl = rawRedirect ? sanitizeRedirectPath(rawRedirect, "") : "";
  const { register, isAuthenticated, user, loading: authLoading } = useAuth();
  const { t, locale } = useI18n();
  const isLastFirst = locale === "vi";

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    firstName?: string;
    lastName?: string;
    email?: string;
    password?: string;
  }>({});

  const clearFieldError = (
    field: "firstName" | "lastName" | "email" | "password",
  ) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (error) setError(null);
  };

  // If already logged in, redirect immediately
  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      if (redirectUrl) {
        router.replace(redirectUrl);
      } else if (user?.organizationId) {
        router.replace("/dashboard");
      } else {
        router.replace("/auth/onboarding");
      }
    }
  }, [isAuthenticated, user, authLoading, redirectUrl, router]);

  if (isAuthenticated) {
    return (
      <div className="flex flex-col items-center justify-center p-8 space-y-3">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <p className="text-xs text-muted-foreground font-medium">
          {t("auth.alreadySignedIn")}
        </p>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-8 space-y-3">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <p className="text-xs text-muted-foreground font-medium">
          {t("common.loading")}
        </p>
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const trimmedEmail = email.trim();
    const validationErrors: {
      firstName?: string;
      lastName?: string;
      email?: string;
      password?: string;
    } = {};

    if (!trimmedFirst) {
      validationErrors.firstName = t("candidates.errors.firstNameRequired");
    }
    if (!trimmedLast) {
      validationErrors.lastName = t("candidates.errors.lastNameRequired");
    }
    if (!trimmedEmail || !isValidEmail(trimmedEmail)) {
      validationErrors.email = t("validation.emailInvalid");
    }
    if (!password) {
      validationErrors.password = t("validation.passwordRequired");
    } else if (password.length < 6) {
      validationErrors.password = t("auth.errorPasswordMinLength");
    }

    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      const order: Array<"firstName" | "lastName" | "email" | "password"> =
        isLastFirst
          ? ["lastName", "firstName", "email", "password"]
          : ["firstName", "lastName", "email", "password"];
      focusFirstInvalidField(order, validationErrors, {
        firstName: "register-firstName",
        lastName: "register-lastName",
        email: "register-email",
        password: "register-password",
      });
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setFieldErrors({});
      const user = await register(
        trimmedFirst,
        trimmedLast,
        trimmedEmail,
        password,
      );

      // Smart routing: if coming from invite link (/auth/join/[token]), return there!
      if (redirectUrl) {
        router.push(redirectUrl);
      } else if (!user.organizationId) {
        router.push("/auth/onboarding");
      } else {
        router.push("/dashboard");
      }
    } catch (err: unknown) {
      console.error(err);
      const apiFieldErrors = mapApiFieldErrors<
        "firstName" | "lastName" | "email" | "password"
      >(err, {
        fieldMap: {
          firstName: "firstName",
          lastName: "lastName",
          email: "email",
          password: "password",
        },
        codeToField: {
          USER_EMAIL_EXISTS: "email",
        },
        t,
      });
      if (Object.keys(apiFieldErrors).length > 0) {
        setFieldErrors(apiFieldErrors);
        const order: Array<"firstName" | "lastName" | "email" | "password"> =
          isLastFirst
            ? ["lastName", "firstName", "email", "password"]
            : ["firstName", "lastName", "email", "password"];
        focusFirstInvalidField(order, apiFieldErrors, {
          firstName: "register-firstName",
          lastName: "register-lastName",
          email: "register-email",
          password: "register-password",
        });
      } else {
        setError(getApiErrorMessage(err, t, "auth.errorAuthFailed"));
      }
    } finally {
      setLoading(false);
    }
  };

  const nameFields: Array<{
    id: string;
    fieldKey: "firstName" | "lastName";
    label: string;
    placeholder: string;
    value: string;
    onChange: (value: string) => void;
  }> = isLastFirst
    ? [
        {
          id: "register-lastName",
          fieldKey: "lastName",
          label: t("auth.lastNameLabel"),
          placeholder: t("auth.lastNamePlaceholder"),
          value: lastName,
          onChange: (val) => {
            setLastName(val);
            clearFieldError("lastName");
          },
        },
        {
          id: "register-firstName",
          fieldKey: "firstName",
          label: t("auth.firstNameLabel"),
          placeholder: t("auth.firstNamePlaceholder"),
          value: firstName,
          onChange: (val) => {
            setFirstName(val);
            clearFieldError("firstName");
          },
        },
      ]
    : [
        {
          id: "register-firstName",
          fieldKey: "firstName",
          label: t("auth.firstNameLabel"),
          placeholder: t("auth.firstNamePlaceholder"),
          value: firstName,
          onChange: (val) => {
            setFirstName(val);
            clearFieldError("firstName");
          },
        },
        {
          id: "register-lastName",
          fieldKey: "lastName",
          label: t("auth.lastNameLabel"),
          placeholder: t("auth.lastNamePlaceholder"),
          value: lastName,
          onChange: (val) => {
            setLastName(val);
            clearFieldError("lastName");
          },
        },
      ];

  const loginHref = redirectUrl
    ? `/auth/login?redirect=${encodeURIComponent(redirectUrl)}`
    : "/auth/login";

  return (
    <div className="space-y-6">
      <div>
        <div className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary mb-2">
          <Building2 className="h-3.5 w-3.5" /> {t("auth.recruiterSignUp")}
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          {t("auth.registerTitle")}
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          {t("auth.registerSubtitle")}
        </p>
      </div>

      {/* Error Message */}
      {error && (
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300 flex items-start gap-2 animate-in fade-in"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Register Form */}
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {nameFields.map((field) => {
            const errText = fieldErrors[field.fieldKey];
            const errId = `${field.id}-error`;
            return (
              <div key={field.id}>
                <label
                  htmlFor={field.id}
                  className="text-xs font-semibold text-foreground flex items-center gap-1.5"
                >
                  <UserIcon className="h-3.5 w-3.5 text-muted-foreground" />{" "}
                  <span>
                    {field.label}{" "}
                    <span className="text-destructive" aria-hidden="true">
                      *
                    </span>
                  </span>
                </label>
                <Input
                  id={field.id}
                  type="text"
                  aria-invalid={Boolean(errText) || undefined}
                  aria-describedby={errText ? errId : undefined}
                  placeholder={field.placeholder}
                  value={field.value}
                  onChange={(e) => field.onChange(e.target.value)}
                  className="mt-1 h-10 text-xs rounded-md bg-background"
                  required
                />
                <FieldError id={errId} message={errText} />
              </div>
            );
          })}
        </div>

        <div>
          <label
            htmlFor="register-email"
            className="text-xs font-semibold text-foreground flex items-center gap-1.5"
          >
            <Mail className="h-3.5 w-3.5 text-muted-foreground" />{" "}
            <span>
              {t("auth.emailLabel")}{" "}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
            </span>
          </label>
          <Input
            id="register-email"
            type="email"
            aria-invalid={Boolean(fieldErrors.email) || undefined}
            aria-describedby={
              fieldErrors.email ? "register-email-error" : undefined
            }
            placeholder={t("auth.emailPlaceholder")}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearFieldError("email");
            }}
            onBlur={() => {
              const trimmed = email.trim();
              if (trimmed && !isValidEmail(trimmed)) {
                setFieldErrors((prev) => ({
                  ...prev,
                  email: t("validation.emailInvalid"),
                }));
              }
            }}
            className="mt-1 h-10 text-xs rounded-md bg-background"
            required
          />
          <FieldError id="register-email-error" message={fieldErrors.email} />
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="register-password"
              className="text-xs font-semibold text-foreground flex items-center gap-1.5"
            >
              <Lock className="h-3.5 w-3.5 text-muted-foreground" />{" "}
              <span>
                {t("auth.passwordLabel")}{" "}
                <span className="text-destructive" aria-hidden="true">
                  *
                </span>
              </span>
            </label>
            <span className="text-[11px] text-muted-foreground">
              {t("auth.minPasswordLength")}
            </span>
          </div>
          <div className="relative mt-1">
            <Input
              id="register-password"
              type={showPassword ? "text" : "password"}
              aria-invalid={Boolean(fieldErrors.password) || undefined}
              aria-describedby={
                fieldErrors.password ? "register-password-error" : undefined
              }
              placeholder={t("auth.passwordPlaceholder")}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFieldError("password");
              }}
              onBlur={() => {
                if (password.length > 0 && password.length < 6) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    password: t("auth.errorPasswordMinLength"),
                  }));
                }
              }}
              className="pr-10 h-10 text-xs rounded-md bg-background"
              required
              minLength={6}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={
                showPassword ? t("auth.hidePassword") : t("auth.showPassword")
              }
              aria-pressed={showPassword}
              className="absolute right-1 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <FieldError
            id="register-password-error"
            message={fieldErrors.password}
          />
        </div>

        <Button
          type="submit"
          disabled={
            loading ||
            !firstName.trim() ||
            !lastName.trim() ||
            !email.trim() ||
            !password
          }
          className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-xs h-10 rounded-md shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{t("auth.signingUp")}</span>
            </>
          ) : (
            <span>{t("auth.signUpButton")}</span>
          )}
        </Button>
      </form>

      {/* Login Link */}
      <div className="pt-2 flex flex-wrap items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <span>{t("auth.hasAccount")}</span>
        <Link
          href={loginHref}
          prefetch={false}
          className="font-semibold text-primary hover:underline inline-flex items-center gap-1 hover:text-primary/80 transition-colors"
        >
          <LogIn className="h-3.5 w-3.5" />
          <span>{t("auth.loginLink")}</span>
        </Link>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
      }
    >
      <RegisterForm />
    </Suspense>
  );
}
