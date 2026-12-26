import { api } from '../../lib/api.js';
import { storeOne } from '../conversations/conversationsApi.js';

export const aiApi = api.injectEndpoints({
  endpoints: (build) => ({
    getAiInfo: build.query({ query: () => 'ai', keepUnusedDataFor: 0 }),
    // Not kept here. The server keeps it, and checks each time that I may still see it.
    getSummary: build.query({
      query: ({ id, after, upTo }) => ({
        url: `conversations/${id}/summary`,
        method: 'POST',
        body: { after, upTo },
      }),
      keepUnusedDataFor: 0,
    }),
    setAiSwitch: build.mutation({
      query: ({ id, isOn }) => ({ url: `conversations/${id}/ai`, method: 'PUT', body: { isOn } }),
      onQueryStarted: storeOne,
    }),
  }),
});

export const { useGetAiInfoQuery, useGetSummaryQuery, useSetAiSwitchMutation } = aiApi;
