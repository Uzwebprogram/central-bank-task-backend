const fail = (): never => {
  throw new Error('not available in tests');
};
export default class Stub {}
export const randomState = (): string => Math.random().toString(36).slice(2);
export const randomNonce = randomState;
export const randomPKCECodeVerifier = randomState;
export const createRemoteJWKSet = fail;
export const jwtVerify = fail;
