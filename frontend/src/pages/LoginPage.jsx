import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router';
import { Input } from '../components/Input.jsx';
import { applyServerError } from '../features/auth/applyServerError.js';
import { AuthForm } from '../features/auth/AuthForm.jsx';
import { useLoginMutation } from '../features/auth/authApi.js';
import { PasswordInput } from '../features/auth/PasswordInput.jsx';

export function LoginPage() {
  const { state } = useLocation();
  const [login, { isLoading }] = useLoginMutation();
  const [formError, setFormError] = useState(null);
  const { register, handleSubmit, setError, formState } = useForm();

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const { error } = await login(values);
    if (error) setFormError(applyServerError(error, setError));
  });

  return (
    <AuthForm
      title="Sign in"
      submitText="Sign in"
      busyText="Signing in"
      isBusy={isLoading}
      error={formError}
      onSubmit={onSubmit}
      footer={
        <>
          New here?{' '}
          <Link to="/register" state={state} className="font-semibold text-link underline">
            Create an account
          </Link>
        </>
      }
    >
      <Input
        label="Email"
        type="email"
        autoComplete="email"
        error={formState.errors.email?.message}
        {...register('email', { required: 'Enter your email address' })}
      />
      <PasswordInput
        label="Password"
        autoComplete="current-password"
        error={formState.errors.password?.message}
        {...register('password', { required: 'Enter your password' })}
      />
    </AuthForm>
  );
}
