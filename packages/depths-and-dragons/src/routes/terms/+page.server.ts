import { marked } from 'marked';
import raw from '../../../../../TERMS_OF_SERVICE.md?raw';

export const load = () => ({ html: marked.parse(raw) as string });
