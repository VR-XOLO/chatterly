import { useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../../components/Button.jsx';
import { Input } from '../../components/Input.jsx';
import { applyServerError } from '../auth/applyServerError.js';
import { useUsernameCheck, validateUsername } from '../auth/useUsernameCheck.js';
import { toastShown } from '../toast/toastSlice.js';
import { AvatarSettings } from './AvatarSettings.jsx';
import { useUpdateProfileMutation } from './settingsApi.js';

const pickFields = ({ name, username, about }) => ({ name, username, about });

export function ProfileSettings() {
  const dispatch = useDispatch();
  const emailId = useId();
  const user = useSelector((state) => state.session.user);
  const [save, { isLoading }] = useUpdateProfileMutation();
  const [formError, setFormError] = useState(null);
  const { register, handleSubmit, setError, formState, control, reset } = useForm({
    mode: 'onTouched',
    defaultValues: pickFields(user),
  });
  const { errors, isDirty } = formState;
  const check = useUsernameCheck(useWatch({ control, name: 'username' }), user.username);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const { data, error } = await save(values);
    if (error) {
      setFormError(applyServerError(error, setError));
      return;
    }
    reset(pickFields(data.user));
    dispatch(toastShown({ message: 'Profile saved' }));
  });

  return (
    <>
      <AvatarSettings user={user} />
      <form noValidate onSubmit={onSubmit} className="mt-6 grid gap-4 border-t border-line pt-6">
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
          hint={check.hint ?? 'People find you by this name'}
          autoCapitalize="none"
          spellCheck={false}
          error={errors.username?.message ?? check.error}
          {...register('username', { validate: validateUsername })}
        />
        <Input
          label="About"
          hint="Up to 140 characters. Anyone can see this."
          error={errors.about?.message}
          {...register('about', {
            maxLength: { value: 140, message: 'Use 140 characters or fewer' },
          })}
        />
        <div>
          <p id={emailId} className="mb-1 font-semibold">
            Email
          </p>
          <p aria-labelledby={emailId} className="wrap-anywhere">
            {user.email}
          </p>
          <p className="mt-1 text-sm text-muted">Only you can see this</p>
        </div>
        <p role="alert" className="text-error empty:hidden">
          {formError}
        </p>
        <Button
          type="submit"
          variant="primary"
          className="justify-self-start"
          disabled={!isDirty}
          loading={isLoading}
          loadingText="Saving"
        >
          Save profile
        </Button>
      </form>
    </>
  );
}
