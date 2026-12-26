import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useLocation } from 'react-router';
import { Input } from '../components/Input.jsx';
import { applyServerError } from '../features/auth/applyServerError.js';
import { AuthForm } from '../features/auth/AuthForm.jsx';
import { useRegisterMutation } from '../features/auth/authApi.js';
import { PasswordInput } from '../features/auth/PasswordInput.jsx';
import { useUsernameCheck, validateUsername } from '../features/auth/useUsernameCheck.js';

export function RegisterPage() {
  const { state } = useLocation();
  const [createAccount, { isLoading }] = useRegisterMutation();
  const [formError, setFormError] = useState(null);
  const { register, handleSubmit, setError, formState, control } = useForm({
    mode: 'onTouched',
    defaultValues: { name: '', username: '', email: '', password: '' },
  });
  const { errors } = formState;
  const check = useUsernameCheck(useWatch({ control, name: 'username' }));

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const { error } = await createAccount(values);
    if (error) setFormError(applyServerError(error, setError));
  });

  return (
    <AuthForm
      title="Create an account"
      submitText="Create account"
      busyText="Creating account"
      isBusy={isLoading}
      error={formError}
      onSubmit={onSubmit}
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" state={state} className="font-semibold text-link underline">
            Sign in
          </Link>
        </>
      }
    >
      <Input
        label="Name"
        autoComplete="name"
        error={errors.name?.message}
        {...register('name', {
          validate: (value) => value.trim() !== '' || 'Enter your name',
          maxLength: { value: 50, message: 'Use 50 characters or fewer' },
        })}
      />
      <Input
        label="Username"
        hint={
          check.hint ?? 'People find you by this name. 3 to 20 letters, numbers or underscores.'
        }
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        error={errors.username?.message ?? check.error}
        {...register('username', { validate: validateUsername })}
      />
      <Input
        label="Email"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...register('email', {
          required: 'Enter your email address',
          pattern: {
            value: /^\s*\S+@\S+\.\S+\s*$/,
            message: 'Enter a full email address, such as priya@example.com',
          },
        })}
      />
      <PasswordInput
        label="Password"
        hint="At least 8 characters"
        autoComplete="new-password"
        error={errors.password?.message}
        {...register('password', {
          required: 'Choose a password',
          minLength: { value: 8, message: 'Use at least 8 characters' },
        })}
      />
    </AuthForm>
  );
}
