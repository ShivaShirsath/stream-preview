// The app's styling comes from morphkit (../morphkit, its own repository): 20 morphs × light/dark
// behind one token contract. Pages that are UI (studio, landing, settings, design gallery) import
// this module; the overlay itself (/:user/preview) never does, so OBS pages stay lightweight.
import '@shivashirsath/morphkit/css';

export { MORPHS, getMorph, morphAttrs, normalize } from '@shivashirsath/morphkit';
export { MorphPicker, useMorph } from '@shivashirsath/morphkit/react';

/** localStorage key shared by every page, so a style picked in the studio follows you everywhere. */
export const THEME_KEY = 'sp:theme';
