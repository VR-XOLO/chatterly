/** Profile photos are stored at 512 pixels and shown at 256. Returns the address of the stored size. */
export const toLargePhoto = (url) => url.replace('/c_fill,h_256,w_256/', '/c_fill,h_512,w_512/');
