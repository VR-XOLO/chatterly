import { api } from '../../lib/api.js';
import { userUpdated } from '../auth/sessionSlice.js';

async function keepUser(_args, { dispatch, queryFulfilled }) {
  try {
    dispatch(userUpdated((await queryFulfilled).data.user));
  } catch {
    // The page shows the error.
  }
}

export const settingsApi = api.injectEndpoints({
  endpoints: (build) => ({
    updateProfile: build.mutation({
      query: (body) => ({ url: 'users/me', method: 'PATCH', body }),
      onQueryStarted: keepUser,
    }),
    changePassword: build.mutation({
      query: (body) => ({ url: 'users/me/password', method: 'POST', body }),
    }),
    signUpload: build.mutation({
      query: (body) => ({ url: 'uploads/signature', method: 'POST', body }),
    }),
    saveAvatar: build.mutation({
      query: (publicId) => ({ url: 'users/me/avatar', method: 'PUT', body: { publicId } }),
      onQueryStarted: keepUser,
    }),
    removeAvatar: build.mutation({
      query: () => ({ url: 'users/me/avatar', method: 'DELETE' }),
      onQueryStarted: keepUser,
    }),
  }),
});

export const {
  useUpdateProfileMutation,
  useChangePasswordMutation,
  useSignUploadMutation,
  useSaveAvatarMutation,
  useRemoveAvatarMutation,
} = settingsApi;
