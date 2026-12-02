/// <reference types="vite/client" />
import type { DetailedHTMLProps, HTMLAttributes } from 'react';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'adsgram-task': DetailedHTMLProps<
        HTMLAttributes<HTMLElement> & {
          'data-block-id'?: string;
          'data-debug'?: string;
          'data-debug-console'?: string;
        },
        HTMLElement
      >;
    }
  }
}
