// Features that are built but not switched on for visitors yet.
//
// save: the Save action on bookmark tiles and "Only bookmarks I saved" in Filters,
// a list kept in the visitor's own browser. Off until the owner decides what Save
// does. Turn it on for a build with VITE_FLAG_SAVE=1, or in development with
// ?flags=save in the address.
const devFlags = import.meta.env.DEV && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('flags') || '' : '';
const dev = new Set(devFlags.split(',').filter(Boolean));

export const FLAGS = Object.freeze({
  save: import.meta.env.VITE_FLAG_SAVE === '1' || dev.has('save'),
});
