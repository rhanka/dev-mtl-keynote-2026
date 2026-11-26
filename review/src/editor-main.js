// Entry of the local script editor bundle (review/dist/editor.js): injected by review/server.mjs with EDIT=1 only.
// A bundle of its own, so that the review module that may be published (REVIEW_REMOTE) holds no byte of the editor.
import { startEditor } from './editor.js';
const go = () => startEditor(window.DECK_REVIEW);
if (window.Presenter) go(); else window.addEventListener('load', go);
