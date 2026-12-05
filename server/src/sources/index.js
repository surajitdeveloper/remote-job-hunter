import remotive from './remotive.js';
import remoteok from './remoteok.js';
import arbeitnow from './arbeitnow.js';
import jobicy from './jobicy.js';
import himalayas from './himalayas.js';
import weworkremotely from './weworkremotely.js';
import ats from './ats.js';
import wfh from './wfh.js';
import remotejobs from './remotejobs.js';

// To add a board: create a file exporting { name, label, site, fetch() } that returns
// jobs in the same shape, then add it here and to DEFAULT_SETTINGS.sources.
export const SOURCES = [remotive, remoteok, arbeitnow, jobicy, himalayas, weworkremotely, ats, wfh, remotejobs];
