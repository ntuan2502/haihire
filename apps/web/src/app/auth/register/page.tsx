"use client";

import { useState, useEffect, Suspense, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import {
  AppButton,
  PasswordInput,
  FieldError,
  TurnstileWidget,
} from "@/components/shared";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Lock,
  Mail,
  User as UserIcon,
  AlertCircle,
  Building2,
  Loader2,
  LogIn,
} from "lucide-react";
import { useI18n } from "@/i18n";
import { useFormErrors } from "@/hooks/use-form-errors";
import { usePublicAuthConfig } from "@/hooks/use-public-auth-config";
import { sanitizeRedirectPath } from "@/lib/utils";
import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USER_NAME_MAX_LENGTH,
  isValidEmail,
  registerSchema,
} from "@haihire/shared";

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get("redirect");
  const redirectUrl = rawRedirect ? sanitizeRedirectPath(rawRedirect, "") : "";
  const { register, isAuthenticated, user, loading: authLoading } = useAuth();
  const { data: authConfig } = usePublicAuthConfig();
  const { t, locale } = useI18n();
  const isLastFirst = locale === "vi";

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [acceptLegalTerms, setAcceptLegalTerms] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const {
    fieldErrors,
    setFieldErrors,
    formError: error,
    clearFieldError,
    clearAllErrors,
    applyValidationErrors,
    applyApiError,
  } = useFormErrors<
    | "firstName"
    | "lastName"
    | "email"
    | "password"
    | "acceptLegalTerms"
    | "captchaToken"
  >({
    order: isLastFirst
      ? [
          "lastName",
          "firstName",
          "email",
          "password",
          "acceptLegalTerms",
          "captchaToken",
        ]
      : [
          "firstName",
          "lastName",
          "email",
          "password",
          "acceptLegalTerms",
          "captchaToken",
        ],
    idMap: {
      firstName: "register-firstName",
      lastName: "register-lastName",
      email: "register-email",
      password: "register-password",
      acceptLegalTerms: "register-accept-legal-terms",
      captchaToken: "register-turnstile",
    },
  });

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
      acceptLegalTerms?: string;
      captchaToken?: string;
    } = {};

    const parsed = registerSchema.safeParse({
      firstName: trimmedFirst,
      lastName: trimmedLast,
      email: trimmedEmail,
      password,
      acceptLegalTerms,
      ...(captchaToken ? { captchaToken } : {}),
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "firstName" && !validationErrors.firstName) {
          validationErrors.firstName =
            issue.code === "too_big"
              ? t("validation.nameMaxLength", { max: USER_NAME_MAX_LENGTH })
              : t("candidates.errors.firstNameRequired");
        } else if (field === "lastName" && !validationErrors.lastName) {
          validationErrors.lastName =
            issue.code === "too_big"
              ? t("validation.nameMaxLength", { max: USER_NAME_MAX_LENGTH })
              : t("candidates.errors.lastNameRequired");
        } else if (field === "email" && !validationErrors.email) {
          validationErrors.email = t("validation.emailInvalid");
        } else if (field === "password" && !validationErrors.password) {
          validationErrors.password = !password
            ? t("validation.passwordRequired")
            : t("auth.errorPasswordMinLength", { min: PASSWORD_MIN_LENGTH });
        } else if (
          field === "acceptLegalTerms" &&
          !validationErrors.acceptLegalTerms
        ) {
          validationErrors.acceptLegalTerms = t("auth.errorAcceptLegalTerms");
        }
      }
    }

    if (authConfig?.turnstileEnabled && !captchaToken) {
      validationErrors.captchaToken = t("auth.captchaRequired");
    }

    if (applyValidationErrors(validationErrors)) {
      return;
    }

    try {
      setLoading(true);
      clearAllErrors();
      const user = captchaToken
        ? await register(
            trimmedFirst,
            trimmedLast,
            trimmedEmail,
            password,
            acceptLegalTerms,
            captchaToken,
          )
        : await register(
            trimmedFirst,
            trimmedLast,
            trimmedEmail,
            password,
            acceptLegalTerms,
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
      setCaptchaToken("");
      setCaptchaResetKey((prev) => prev + 1);
      applyApiError(err, {
        fieldMap: {
          firstName: "firstName",
          lastName: "lastName",
          email: "email",
          password: "password",
          acceptLegalTerms: "acceptLegalTerms",
          captchaToken: "captchaToken",
        },
        codeToField: {
          USER_EMAIL_EXISTS: "email",
          CAPTCHA_REQUIRED: "captchaToken",
          CAPTCHA_VERIFICATION_FAILED: "captchaToken",
        },
        fallbackKey: "auth.errorAuthFailed",
        t,
      });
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
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t("auth.registerTitle")}
        </h1>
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
                  maxLength={USER_NAME_MAX_LENGTH}
                  aria-invalid={Boolean(errText) || undefined}
                  aria-describedby={errText ? errId : undefined}
                  placeholder={field.placeholder}
                  value={field.value}
                  onChange={(e) => field.onChange(e.target.value)}
                  className="mt-1 rounded-md bg-background"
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
            maxLength={EMAIL_MAX_LENGTH}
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
            className="mt-1 rounded-md bg-background"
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
            <span className="text-xs text-muted-foreground">
              {t("auth.minPasswordLength", { min: PASSWORD_MIN_LENGTH })}
            </span>
          </div>
          <PasswordInput
            id="register-password"
            wrapperClassName="mt-1"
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
              if (
                password.length > 0 &&
                password.length < PASSWORD_MIN_LENGTH
              ) {
                setFieldErrors((prev) => ({
                  ...prev,
                  password: t("auth.errorPasswordMinLength", {
                    min: PASSWORD_MIN_LENGTH,
                  }),
                }));
              }
            }}
            className="rounded-md bg-background"
            required
            minLength={PASSWORD_MIN_LENGTH}
          />
          <FieldError
            id="register-password-error"
            message={fieldErrors.password}
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-start gap-2.5">
            <Checkbox
              id="register-accept-legal-terms"
              checked={acceptLegalTerms}
              onCheckedChange={(checked) => {
                setAcceptLegalTerms(checked === true);
                clearFieldError("acceptLegalTerms");
              }}
              required
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.acceptLegalTerms) || undefined}
              aria-describedby={
                fieldErrors.acceptLegalTerms
                  ? "register-legal-terms-error"
                  : undefined
              }
              className="mt-0.5 cursor-pointer"
            />
            <label
              htmlFor="register-accept-legal-terms"
              className="text-xs leading-relaxed text-muted-foreground cursor-pointer"
            >
              {t("auth.legalNoticePrefix")}{" "}
              <Link
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-foreground underline underline-offset-2 hover:text-primary transition-colors"
              >
                {t("landing.footerTerms")}
              </Link>{" "}
              {t("auth.legalNoticeAnd")}{" "}
              <Link
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-foreground underline underline-offset-2 hover:text-primary transition-colors"
              >
                {t("landing.footerPrivacy")}
              </Link>
              {t("auth.legalNoticeSuffix")}{" "}
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
            </label>
          </div>
          <FieldError
            id="register-legal-terms-error"
            message={fieldErrors.acceptLegalTerms}
          />
        </div>

        <TurnstileWidget
          id="register-turnstile"
          resetKey={captchaResetKey}
          onToken={(token) => {
            setCaptchaToken(token);
            clearFieldError("captchaToken");
          }}
          onExpire={() => setCaptchaToken("")}
          onError={() => setCaptchaToken("")}
          error={fieldErrors.captchaToken}
        />

        <AppButton
          type="submit"
          size="lg"
          pending={loading}
          disabled={
            !firstName.trim() || !lastName.trim() || !email.trim() || !password
          }
          className="w-full font-bold text-xs"
        >
          {loading ? t("auth.signingUp") : t("auth.signUpButton")}
        </AppButton>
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
