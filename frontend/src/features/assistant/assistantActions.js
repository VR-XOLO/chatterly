import { toastShown } from '../toast/toastSlice.js';
import { assistantApi } from './assistantApi.js';
import { assistantActions as actions, selectAssistant } from './assistantSlice.js';

const { getTurns, ask: askApi, regenerate: regenerateApi, stop: stopApi } = assistantApi.endpoints;
const once = { track: false };

const fetchTurns = (params) => getTurns.initiate(params, { subscribe: false, forceRefetch: true });

/** Loads the newest page, and with it the answer being written. */
export const load = () => async (dispatch, getState) => {
  if (selectAssistant(getState()).isRefreshing) return;
  dispatch(actions.loadStarted());
  const { data, error } = await dispatch(fetchTurns({}));
  dispatch(data ? actions.loaded(data) : actions.loadFailed(error));
};

export const open = () => (dispatch, getState) => {
  const { status } = selectAssistant(getState());
  return status === 'idle' || status === 'failed' ? dispatch(load()) : undefined;
};

export const loadOlder = () => async (dispatch, getState) => {
  const { turns, older } = selectAssistant(getState());
  if (older === 'loading') return;
  dispatch(actions.olderRequested());
  const { data } = await dispatch(fetchTurns({ before: turns[0].seq }));
  dispatch(data ? actions.olderLoaded(data) : actions.olderFailed());
};

const sendPending = () => async (dispatch, getState) => {
  const { clientId, text } = selectAssistant(getState()).pending;
  const { data, error } = await dispatch(askApi.initiate({ clientId, text }, once));
  dispatch(data ? actions.started(data) : actions.askFailed({ clientId, error }));
};

export const ask = (text) => (dispatch) => {
  dispatch(actions.asked({ clientId: crypto.randomUUID(), text }));
  return dispatch(sendPending());
};

export const retryAsk = () => (dispatch) => {
  dispatch(actions.askRetried());
  return dispatch(sendPending());
};

const showError = ({ message }) => toastShown({ message, tone: 'error' });

export const regenerate = (turnId) => async (dispatch) => {
  const { data, error } = await dispatch(regenerateApi.initiate(turnId, once));
  dispatch(data ? actions.started(data) : showError(error));
};

/** The answer ends for all tabs through the socket. */
export const stop = (replyId) => async (dispatch) => {
  const { error } = await dispatch(stopApi.initiate(replyId, once));
  if (error) dispatch(showError(error));
};

/** Returns whether it worked. */
export const clear = () => async (dispatch) => {
  const { error } = await dispatch(assistantApi.endpoints.clear.initiate(undefined, once));
  dispatch(error ? showError(error) : actions.cleared());
  return !error;
};

/** A piece of an answer. When one before it is missing, everything is loaded again. */
export const receiveChunk = (chunk) => (dispatch, getState) => {
  const { status, reply, endedId } = selectAssistant(getState());
  if (status !== 'ready' || chunk.replyId === endedId) return;
  if (reply?.id === chunk.replyId && chunk.at <= reply.text.length) {
    dispatch(actions.chunkReceived(chunk));
  } else dispatch(load());
};

/** Runs whenever the live connection is up again. */
export const restoreAssistant = () => async (dispatch, getState) => {
  if (selectAssistant(getState()).status === 'idle') return;
  await dispatch(load());
  const { pending } = selectAssistant(getState());
  if (pending?.error?.code === 'SERVER_UNAVAILABLE') await dispatch(retryAsk());
};
