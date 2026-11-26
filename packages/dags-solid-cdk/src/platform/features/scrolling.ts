/**
 * @license
 * Derived from Angular.
 * Copyright Google LLC All Rights Reserved.
 *
 * Use of this source code is governed by an MIT-style license that can be
 * found in the LICENSE file at https://angular.dev/license
 *
 * Modifications Copyright (c) 2026 Dag Nygard
 */

let rtlScrollAxisType: 'normal' | 'negated' | 'inverted' = null!
let bttScrollAxisType: 'normal' | 'negated' = null!;

/**
 * Detects the browser's RTL scroll axis behavior.
 *
 * @returns The RTL scroll axis type:
 * - `'normal'` – `scrollLeft` increases from `0` to the maximum scroll offset.
 * - `'negated'` – `scrollLeft` decreases from `0` to the negative maximum scroll offset.
 * - `'inverted'` – `scrollLeft` decreases from the maximum scroll offset to `0`.
 */
export function getRtlScrollAxisType(): 'normal' | 'negated' | 'inverted' {
  // We can't check unless we're on the browser. Just assume 'normal' if we're not.
  if (typeof document !== 'object' || !document) {
    return 'normal';
  }

  if (rtlScrollAxisType == null) {
    // Create a 1px wide scrolling container and a 2px wide content element.
    const scrollContainer = document.createElement('div');
    const containerStyle = scrollContainer.style;
    scrollContainer.dir = 'rtl';
    containerStyle.width = '1px';
    containerStyle.overflow = 'auto';
    containerStyle.visibility = 'hidden';
    containerStyle.pointerEvents = 'none';
    containerStyle.position = 'absolute';

    const content = document.createElement('div');
    const contentStyle = content.style;
    contentStyle.width = '2px';
    contentStyle.height = '1px';

    scrollContainer.appendChild(content);
    document.body.appendChild(scrollContainer);

    rtlScrollAxisType = 'normal';

    // The viewport starts scrolled all the way to the right in RTL mode. If we are in a NORMAL
    // browser this would mean that the scrollLeft should be 1. If it's zero instead we know we're
    // dealing with one of the other two types of browsers.
    if (scrollContainer.scrollLeft === 0) {
      // In a NEGATED browser the scrollLeft is always somewhere in [-maxScrollAmount, 0]. For an
      // INVERTED browser it is always somewhere in [0, maxScrollAmount]. We can determine which by
      // setting to the scrollLeft to 1. This is past the max for a NEGATED browser, so it will
      // return 0 when we read it again.
      scrollContainer.scrollLeft = 1;
      rtlScrollAxisType =
        scrollContainer.scrollLeft === 0 ? 'negated' : 'inverted';
    }

    scrollContainer.remove();
  }
  return rtlScrollAxisType;
}

/**
 * Detects the browser's bottom-to-top scroll axis behavior.
 *
 * @returns The BTT scroll axis type:
 * - `'normal'` – `scrollTop` increases from `0` to the maximum scroll offset.
 * - `'negated'` – `scrollTop` decreases from `0` to the negative maximum scroll offset.
 */
export function getBttScrollAxisType(): 'normal' | 'negated' {
    if (typeof document !== 'object' || !document) {
        return 'normal';
    }

    if (bttScrollAxisType == null) {
        const scrollContainer = document.createElement('div');
        const containerStyle = scrollContainer.style;

        containerStyle.display = 'flex';
        containerStyle.flexDirection = 'column-reverse';
        containerStyle.width = '1px';
        containerStyle.height = '1px';
        containerStyle.overflow = 'auto';
        containerStyle.visibility = 'hidden';
        containerStyle.pointerEvents = 'none';
        containerStyle.position = 'absolute';

        const content = document.createElement('div');
        const contentStyle = content.style;

        contentStyle.width = '1px';
        contentStyle.height = '2px';
        contentStyle.flexShrink = '0';

        scrollContainer.appendChild(content);
        document.body.appendChild(scrollContainer);

        bttScrollAxisType = scrollContainer.scrollTop <= 0
            ? 'negated'
            : 'normal';

        scrollContainer.remove();
    }

    return bttScrollAxisType;
}