import { createStorage } from './config/cloudinary.js';
import { createModel } from './config/gemini.js';
import { start } from './start.js';

await start({ createStorage, createModel });
