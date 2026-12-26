import { createStorage } from './config/cloudinary.js';
import { start } from './start.js';

await start({ createStorage });
