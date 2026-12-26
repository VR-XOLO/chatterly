import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../../components/Button.jsx';
import { applyServerError } from '../auth/applyServerError.js';
import { PasswordInput } from '../auth/PasswordInput.jsx';
import { toastShown } from '../toast/toastSlice.js';
import { useChangePasswordMutation } from './settingsApi.js';

export function PasswordSettings() {
  const dispatch = useDispatch();
  const email = useSelector((state) => state.session.user.email);
  const [changePassword, { isLoading }] = useChangePasswordMutation();
  const [formError, setFormError] = useState(null);
  const { register, handleSubmit, setError, formState, reset } = useForm();
  const { errors } = formState;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const { error } = await changePassword(values);
    if (error) {
      setFormError(applyServerError(error, setError));
      return;
    }
    reset();
    dispatch(toastShown({ message: 'Password changed. Your other devices are signed out.' }));
  });

  return (
    <form noValidate onSubmit={onSubmit} className="grid gap-4">
      <p className="text-muted">Changing your password signs you out on all other devices.</p>
      {/* Tells password managers which account this belongs to. */}
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <PasswordInput
        label="Current password"
        autoComplete="current-password"
        error={errors.currentPassword?.message}
        {...register('currentPassword', { required: 'Enter your current password' })}
      />
      <PasswordInput
        label="New password"
        hint="At least 8 characters"
        autoComplete="new-password"
        error={errors.newPassword?.message}
        {...register('newPassword', {
          required: 'Choose a password',
          minLength: { value: 8, message: 'Use at least 8 characters' },
        })}
      />
      <p role="alert" className="text-error empty:hidden">
        {formError}
      </p>
      <Button
        type="submit"
        variant="primary"
        className="justify-self-start"
        loading={isLoading}
        loadingText="Changing"
      >
        Change password
      </Button>
    </form>
  );
}
