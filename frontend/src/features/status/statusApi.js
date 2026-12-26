import { api } from '../../lib/api.js';

export const { useGetHealthQuery } = api.injectEndpoints({
  endpoints: (build) => ({
    getHealth: build.query({ query: () => 'health' }),
  }),
});
