import { createRoot, JSX, createEffect, createSignal, For, onMount } from "solid-js";
import { MountableElement, render as solidRender } from "solid-js/web";
import { page } from "vitest/browser";
import { _EstimatedRecordSizeStrategy, _noopVirtualScrollStrategy, estimatedItemSizeStrategy, estimatedRecordSizeStrategy } from "./strategies";
import { useVirtualScroll, VirtualFor, VirtualForProps, VirtualScrollOrientation, VirtualScrollViewport, VirtualScrollViewportController } from "../virtual-scroll";
import { getBttScrollAxisType, getRtlScrollAxisType } from "../../platform/platform";

const disposeBag: (() => void)[] = [];

function dispose(): void {
    while (disposeBag.length) {
        disposeBag.shift()!();
    }
}

function inRoot<T>(fn: () => T): T {
    return createRoot((dispose) => {
        disposeBag.push(dispose);
        return fn();
    });
}

function render(code: () => JSX.Element, element: MountableElement, init?: JSX.Element, options?: { owner?: unknown }) {
    disposeBag.push(solidRender(code, element, init, options));
};

function effect(fn: () => void) {
    createRoot((dispose) => {
        createEffect(fn);
        disposeBag.push(dispose);
    });
}

class Awaiter {

    static nextAnimationFrame(): Promise<void> {
        return new Promise((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        });
    }

    static animationFrame(): Promise<void> {
        return new Promise((resolve) => {
            requestAnimationFrame(() => resolve());
        });
    }

    static afterAnimationFrame(): Promise<void> {
        return new Promise((resolve) => {
            requestAnimationFrame(() => setTimeout(() => resolve()));
        });
    }

    static timeout(): Promise<void> {
        return new Promise<void>((resolve) => {
            setTimeout(() => resolve());
        });
    }

    static asap() {
        return Promise.resolve();
    }
}

function scrollElementTo(element: Element, orientation: VirtualScrollOrientation, offset: number): void {
    switch (orientation) {
        case 'verticalTtb':
            element.scrollTop = offset;
            break;
        case 'verticalBtt': {
            switch (getBttScrollAxisType()) {
                case 'normal':
                    element.scrollTop = (element.scrollHeight - element.clientHeight) - offset;
                    break;
                case 'negated':
                    element.scrollTop = -offset;
                    break;
            }
            break;
        }
        case 'horizontalLtr':
            element.scrollLeft = offset;
            break;
        case 'horizontalRtl': {
            switch (getRtlScrollAxisType()) {
                case 'normal':
                    element.scrollLeft = (element.scrollWidth - element.clientWidth) - offset;
                    break;
                case 'negated':
                    element.scrollLeft = -offset;
                    break;
                case 'inverted':
                    element.scrollLeft = offset;
                    break;
            }
            break;
        }
    }
}

function scrollWindowTo(orientation: VirtualScrollOrientation, offset: number): void {
    const doc = document.documentElement;
    switch (orientation) {
        case 'verticalTtb':
            window.scrollTo({ top: offset, behavior: 'instant' });
            break;
        case 'verticalBtt': {
            switch (getBttScrollAxisType()) {
                case 'normal':
                    window.scrollTo({ top: (doc.scrollHeight - window.innerHeight) - offset, behavior: 'instant' });
                    break;
                case 'negated':
                    window.scrollTo({ top: -offset, behavior: 'instant' });
                    break;
            }
            break;
        }
        case 'horizontalLtr':
            window.scrollTo({ left: offset, behavior: 'instant' });
            break;
        case 'horizontalRtl': {
            switch (getRtlScrollAxisType()) {
                case 'normal':
                    window.scrollTo({ left: (doc.scrollWidth - window.innerWidth) - offset, behavior: 'instant' });
                    break;
                case 'negated':
                    window.scrollTo({ left: -offset, behavior: 'instant' });
                    break;
                case 'inverted':
                    window.scrollTo({ left: offset, behavior: 'instant' });
                    break;
            }
            break;
        }
    }
}

function getElementScrollOffset(element: Element, orientation: VirtualScrollOrientation): number {
    switch (orientation) {
        case 'verticalTtb':
            return element.scrollTop;
        case 'verticalBtt': {
            switch (getBttScrollAxisType()) {
                case 'normal':
                    return (element.scrollHeight - element.clientHeight) - element.scrollTop;
                case 'negated':
                    return -element.scrollTop;
            }
        }
        case 'horizontalLtr':
            return element.scrollLeft;
        case 'horizontalRtl': {
            switch (getRtlScrollAxisType()) {
                case 'normal':
                    return (element.scrollWidth - element.clientWidth) - element.scrollLeft;
                case 'negated':
                    return -element.scrollLeft;
                case 'inverted':
                    return element.scrollLeft;
            }
        }
    }
}

function getWindowScrollOffset(orientation: VirtualScrollOrientation): number {
    const doc = document.documentElement;
    switch (orientation) {
        case 'verticalTtb':
            return window.scrollY;
        case 'verticalBtt': {
            switch (getBttScrollAxisType()) {
                case 'normal':
                    return (doc.scrollHeight - window.innerHeight) - window.scrollY;
                case 'negated':
                    return -window.scrollY;
            }
        }
        case 'horizontalLtr':
            return window.scrollX;
        case 'horizontalRtl': {
            switch (getRtlScrollAxisType()) {
                case 'normal':
                    return (doc.scrollWidth - window.innerWidth) - window.scrollX;
                case 'negated':
                    return -window.scrollX;
                case 'inverted':
                    return window.scrollX;
            }
        }
    }
}

function TestVirtualFor<T extends readonly any[], U extends JSX.Element, V extends JSX.Element>(
    props: VirtualForProps<T, U, V> & { childMargin: string, containerPadding?: string }
): JSX.Element {
    const containerSetup = props.containerSetup;
    const orientation = props.orientation || 'verticalTtb';
    const isVertical = orientation.startsWith('vertical');
    let container: HTMLDivElement = null!;
    let expander: HTMLDivElement = null!;

    onMount(() => {
        if (typeof containerSetup === 'function') {
            containerSetup(container, expander);
        } else {
            container.style.display = 'flex';
            container.style.flexShrink = '0'
            container.style.contain = 'content';
            expander.style.flexShrink = '0';
            if (orientation === 'verticalTtb') {
                container.style.flexDirection = 'column';
                container.style.overflowY = 'hidden';
            } else if (orientation === 'verticalBtt') {
                container.style.flexDirection = 'column-reverse';
                container.style.overflowY = 'hidden';
            } else if (orientation === 'horizontalLtr') {
                container.style.flexDirection = 'row';
                container.style.overflowX = 'hidden';
            } else {
                container.style.flexDirection = 'row-reverse';
                container.style.overflowX = 'hidden';
            }
        }
    });
    
    const virtual = useVirtualScroll({
        strategy: props.strategy,
        orientation,
        get data() {
            return props.each as any;
        },
        get key() {
            return props.key
        },
        elementFilter: (element) => element !== expander,
    });

    createEffect(() => {
        const size = virtual.contentSize;
        if (orientation.startsWith('vertical')) {
            container.style.height = `${size}px`;
        } else {
            container.style.width = `${size}px`;
        }
    });

    createEffect(() => {
        const offset = virtual.renderOffset;
        if (isVertical) {
            expander.style.height = `${offset}px`;
        } else {
            expander.style.width = `${offset}px`;
        }
    });

    return (
        <div 
            ref={(el) => {
                container = el;
                virtual.containerRef(el);
            }}
            style={{ padding: props.containerPadding }}
        >
            <div ref={expander}></div>
            <For each={virtual.dataSlice}>{(item, index) => (
                <div
                    style={{margin: props.childMargin }}
                >{props.children(item, index)}</div>)
            }</For>
        </div>
    );
}

vitest.mock(import('./strategies'), (importOgModule) => {
    (globalThis as any).__IS_SERVER__ = false;
    return importOgModule();
});

beforeAll(async () => {
    await page.viewport(1280, 720);
    document.body.style.margin = '0';
});

afterEach(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.body.replaceChildren();
    document.documentElement.dir = ''
    dispose();
});

afterAll(() => {
    vitest.doUnmock('./strategies');
    document.body.style.margin = '';
    delete (globalThis as any).__IS_SERVER__;
});

describe('estimatedItemSizeStrategy()', () => {

    it('Should return a noop strategy in a server environment.', () => {
        using serverSpy = vitest.spyOn(globalThis as any, '__IS_SERVER__', 'get').mockReturnValue(true);

        const strategy = estimatedItemSizeStrategy(undefined as any, undefined as any);

        expect(strategy).toBe(_noopVirtualScrollStrategy);
    });

    it('Should throw an error if the first argument is not a number.', () => {
        const errorMessage = 'estimatedItemSizeStrategy(): Invalid first argument! Expected a number.';

        expect(() => estimatedItemSizeStrategy(undefined as any, 100)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(null as any, 100)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy('' as any, 100)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy('50' as any, 100)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(true as any, 100)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(false as any, 100)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(Symbol() as any, 100)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy({} as any, 100)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy([] as any, 100)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy((() => {}) as any, 100)).toThrow(errorMessage);

        expect(() => estimatedItemSizeStrategy(50, 100)).not.toThrow(errorMessage);
    });

    it('Should throw an error if the first argument is NaN.', () => {
        const errorMessage = 'estimatedItemSizeStrategy(): Invalid first argument! NaN is not supported.';

        expect(() => estimatedItemSizeStrategy(NaN, 100)).toThrow(errorMessage);
    });

    it('Should throw an error if the first argument is an infinite number.', () => {
        const errorMessage = 'estimatedItemSizeStrategy(): Invalid first argument! Infinite numbers are not supported.';

        expect(() => estimatedItemSizeStrategy(Infinity, 100)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(-Infinity, 100)).toThrow(errorMessage);
    });

    it('Should throw an error if the second argument is not a number.', () => {
        const errorMessage = 'estimatedItemSizeStrategy(): Invalid second argument! Expected a number.';

        expect(() => estimatedItemSizeStrategy(50, undefined as any)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(50, null as any)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(50, '' as any)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(50, '100' as any)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(50, true as any)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(50, false as any)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(50, Symbol() as any)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(50, {} as any)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(50, [] as any)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(50, (() => {}) as any)).toThrow(errorMessage);

        expect(() => estimatedItemSizeStrategy(50, 100)).not.toThrow(errorMessage);
    });

    it('Should throw an error if the third argument is not an optional boolean.', () => {
        const errorMessage = 'estimatedItemSizeStrategy(): Invalid third argument! Expected a boolean or nothing.';

        expect(() => estimatedItemSizeStrategy(50, 100, 0 as any)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(50, 100, 1 as any)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(50, 100, '' as any)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(50, 100, 'A' as any)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(50, 100, Symbol() as any)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(50, 100, {} as any)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(50, 100, [] as any)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(50, 100, (() => {}) as any)).toThrow(errorMessage);

        expect(() => estimatedItemSizeStrategy(50, 100, null as any)).not.toThrow();
        expect(() => estimatedItemSizeStrategy(50, 100, undefined)).not.toThrow();
        expect(() => estimatedItemSizeStrategy(50, 100, true)).not.toThrow();
        expect(() => estimatedItemSizeStrategy(50, 100, false)).not.toThrow();
    })

    it('Should throw an error if the second argument is NaN.', () => {
        const errorMessage = 'estimatedItemSizeStrategy(): Invalid second argument! NaN is not supported.';

        expect(() => estimatedItemSizeStrategy(50, NaN)).toThrow(errorMessage);
    });

    it('Should throw an error if the second argument is an infinite number.', () => {
        const errorMessage = 'estimatedItemSizeStrategy(): Invalid second argument! Infinite numbers are not supported.';

        expect(() => estimatedItemSizeStrategy(50, Infinity)).toThrow(errorMessage);
        expect(() => estimatedItemSizeStrategy(50, -Infinity)).toThrow(errorMessage);
    });

});

describe('estimatedRecordSizeStrategy()', () => {
    it('Should return a noop strategy in a server environment.', () => {
        using serverSpy = vitest.spyOn(globalThis as any, '__IS_SERVER__', 'get').mockReturnValue(true);

        const strategy = estimatedRecordSizeStrategy(undefined as any);

        expect(strategy).toBe(_noopVirtualScrollStrategy);
    });

    it('Should throw an error if the argument is not a non-array object.', () => {
        const errorMessage = 'estimatedRecordSizeStrategy(): Invalid argument! Expected a non-array object.';

        expect(() => estimatedRecordSizeStrategy(undefined as any)).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(null as any)).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(0 as any)).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(1 as any)).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy('' as any)).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy('A' as any)).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(true as any)).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(false as any)).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(Symbol() as any)).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy([] as any)).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy((() => {}) as any)).toThrow(errorMessage);

        expect(() => estimatedRecordSizeStrategy({} as any)).not.toThrow(errorMessage);
    });

    it('Should throw an error if the \'estimatedSize\' property is not a number.', () => {
        const errorMessage = 'estimatedRecordSizeStrategy({ estimatedSize }): Invalid argument! Expected the \'estimatedSize\' property to be a number.';

        function getOptions(estimatedSize: any): any {
            return { estimatedSize, bufferPx: 100, recordLength: 1 };
        }

        expect(() => estimatedRecordSizeStrategy(getOptions(undefined))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(null))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(''))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions('50'))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(true))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(false))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(Symbol()))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions({}))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions([]))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(() => {}))).toThrow(errorMessage);

        expect(() => estimatedRecordSizeStrategy(getOptions(50))).not.toThrow(errorMessage);
    });

    it('Should throw an error if the \'estimatedSize\' property is NaN.', () => {
        const errorMessage = 'estimatedRecordSizeStrategy({ estimatedSize }): Invalid argument! NaN is not supported.';

        expect(() => estimatedRecordSizeStrategy({ estimatedSize: NaN, bufferPx: 100, recordLength: 1 })).toThrow(errorMessage);
    });

    it('Should throw an error if the \'estimatedSize\' property is an infinite number.', () => {
        const errorMessage = 'estimatedRecordSizeStrategy({ estimatedSize }): Invalid argument! Infinite numbers are not supported.';

        expect(() => estimatedRecordSizeStrategy({ estimatedSize: Infinity, bufferPx: 100, recordLength: 1 })).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy({ estimatedSize: -Infinity, bufferPx: 100, recordLength: 1 })).toThrow(errorMessage);
    });

    it('Should throw an error if the \'bufferPx\' property is not a number.', () => {
        const errorMessage = 'estimatedRecordSizeStrategy({ bufferPx }): Invalid argument! Expected the \'bufferPx\' property to be a number.';

        function getOptions(bufferPx: any): any {
            return { estimatedSize: 50, bufferPx, recordLength: 1 };
        }

        expect(() => estimatedRecordSizeStrategy(getOptions(undefined))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(null))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(''))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions('100'))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(true))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(false))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(Symbol()))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions({}))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions([]))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(() => {}))).toThrow(errorMessage);

        expect(() => estimatedRecordSizeStrategy(getOptions(100))).not.toThrow(errorMessage);
    });

    it('Should throw an error if the \'bufferPx\' property is NaN.', () => {
        const errorMessage = 'estimatedRecordSizeStrategy({ bufferPx }): Invalid argument! NaN is not supported.';

        expect(() => estimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: NaN, recordLength: 1 })).toThrow(errorMessage);
    });

    it('Should throw an error if the \'bufferPx\' property is an infinite number.', () => {
        const errorMessage = 'estimatedRecordSizeStrategy({ bufferPx }): Invalid argument! Infinite numbers are not supported.';

        expect(() => estimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: Infinity, recordLength: 1 })).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: -Infinity, recordLength: 1 })).toThrow(errorMessage);
    });

    it('Should throw an error if the \'recordLength\' property is not a number.', () => {
        const errorMessage = 'estimatedRecordSizeStrategy({ recordLength }): Invalid argument! Expected the \'recordLength\' property to be a number.';

        function getOptions(recordLength: any): any {
            return { estimatedSize: 50, bufferPx: 100, recordLength };
        }

        expect(() => estimatedRecordSizeStrategy(getOptions(undefined))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(null))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(''))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions('1'))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(true))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(false))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(Symbol()))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions({}))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions([]))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(() => {}))).toThrow(errorMessage);

        expect(() => estimatedRecordSizeStrategy(getOptions(1))).not.toThrow(errorMessage);
    });

    it('Should throw an error if the \'recordLength\' property is NaN.', () => {
        const errorMessage = 'estimatedRecordSizeStrategy({ recordLength }): Invalid argument! NaN is not supported.';

        expect(() => estimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: NaN })).toThrow(errorMessage);
    });

    it('Should throw an error if the \'recordLength\' property is an infinite number.', () => {
        const errorMessage = 'estimatedRecordSizeStrategy({ recordLength }): Invalid argument! Infinite numbers are not supported.';

        expect(() => estimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: Infinity })).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: -Infinity })).toThrow(errorMessage);
    });

    it('Should throw an error if the \'includeEndOffset\' property is not an optional boolean.', () => {
        const errorMessage = 'estimatedRecordSizeStrategy({ includeEndOffset }): Invalid argument! Expected the \'includeEndOffset\' property to be a boolean or nothing.';

        function getOptions(includeEndOffset: any): any {
            return { estimatedSize: 50, bufferPx: 100, recordLength: 1, includeEndOffset };
        }

        expect(() => estimatedRecordSizeStrategy(getOptions(0))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(1))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(''))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions('1'))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(Symbol()))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions({}))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions([]))).toThrow(errorMessage);
        expect(() => estimatedRecordSizeStrategy(getOptions(() => {}))).toThrow(errorMessage);
        
        expect(() => estimatedRecordSizeStrategy(getOptions(undefined))).not.toThrow();
        expect(() => estimatedRecordSizeStrategy(getOptions(null))).not.toThrow();
        expect(() => estimatedRecordSizeStrategy(getOptions(true))).not.toThrow();
        expect(() => estimatedRecordSizeStrategy(getOptions(false))).not.toThrow();
    });
});

describe('_EstimatedRecordSizeStrategy', () => {
    it('Should initialize with zeroed metrics and safely ignore lifecycle hooks before attach and after detach.', () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });

        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(0);
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(0);

        expect(() => {
            strategy.onDataLengthChanged(10);
            strategy.onDomContentChanged();
        }).not.toThrow();

        const container = document.body.appendChild(document.createElement('div'));
        strategy.attach({
            viewport: window,
            container,
            orientation: 'verticalTtb',
            dataLength: 10,
        });

        strategy.detach();

        expect(() => {
            strategy.onDataLengthChanged(20);
            strategy.onDomContentChanged();
        }).not.toThrow();
    });

    it('Should clamp and truncate numeric options to their minimum supported values.', async () => {
        const container = document.body.appendChild(document.createElement('div'));
        const strategy = new _EstimatedRecordSizeStrategy({
            estimatedSize: 5.9, // min 20
            bufferPx: 10.7,     // min 100
            recordLength: 0.4,  // min 1
        });

        strategy.attach({
            viewport: window,
            container,
            orientation: 'verticalTtb',
            dataLength: 10,
        });
        disposeBag.push(() => strategy.detach());

        await Awaiter.asap();

        // 10 elements * 20px (instead 5.9px) = 200px
        expect(strategy.contentSize).toBe(200);
        expect(strategy.renderCount).toBe(10);
    });

    it('Should validate arguments passed to attach() and throw descriptive errors in dev mode.', () => {
        const createStrategy = () =>
            new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const validContainer = document.createElement('div');
        const validOptions = {
            viewport: window,
            container: validContainer,
            orientation: 'verticalTtb' as const,
            dataLength: 10,
        };

        // 1. options must be a non-array object
        expect(() => createStrategy().attach(null as any)).toThrow(
            'VirtualScrollStrategy.attach(): Invalid argument! Expected an non array object.'
        );
        expect(() => createStrategy().attach([] as any)).toThrow(
            'VirtualScrollStrategy.attach(): Invalid argument! Expected an non array object.'
        );

        // 2. viewport must be Window or Element
        expect(() => createStrategy().attach({ ...validOptions, viewport: {} as any })).toThrow(
            'VirtualScrollStrategy.attach({ viewport }): Invalid argument! Expected the \'viewport\' property to be a window or an instance of Element.'
        );

        // 3. container must be an Element
        expect(() => createStrategy().attach({ ...validOptions, container: null as any })).toThrow(
            'VirtualScrollStrategy.attach({ container }): Invalid argument! Expected the \'container\' property an instance of Element.'
        );

        // 4. container must not be document.body or document.documentElement
        const bodyOrHtmlError =
            'VirtualScrollStrategy.attach({ container }): Using document.body or document.documentElement as the virtual scroll container is not supported. ' +
            'Wrap the virtualized items in a dedicated container element (e.g., <div> or <ul>).';

        expect(() => createStrategy().attach({ ...validOptions, container: document.body })).toThrow(
            bodyOrHtmlError
        );
        expect(() => createStrategy().attach({ ...validOptions, container: document.documentElement })).toThrow(
            bodyOrHtmlError
        );

        // 5. orientation must be one of the 4 valid values
        expect(() => createStrategy().attach({ ...validOptions, orientation: 'diagonal' as any })).toThrow(
            'VirtualScrollStrategy.attach({ orientation }): Invalid argument! Expected the \'orientation\' property ' +
            'to be one of the following values: \'verticalTtb\', \'verticalBtt\', \'horizontalLtr\', \'horizontalRtl\'.'
        );

        // 6. dataLength must be a finite number (not NaN, not Infinity)
        expect(() => createStrategy().attach({ ...validOptions, dataLength: '10' as any })).toThrow(
            'VirtualScrollStrategy.attach({ dataLength }): Invalid argument! Expected the \'dataLength\' property a number.'
        );
        expect(() => createStrategy().attach({ ...validOptions, dataLength: Number.NaN })).toThrow(
            'VirtualScrollStrategy.attach({ dataLength }): Invalid argument! NaN is not supported.'
        );
        expect(() => createStrategy().attach({ ...validOptions, dataLength: Number.POSITIVE_INFINITY })).toThrow(
            'VirtualScrollStrategy.attach({ dataLength }): Invalid argument! Infinite numbers are not supported.'
        );

        // 7. elementFilter must be a function or undefined
        expect(() => createStrategy().attach({ ...validOptions, elementFilter: 123 as any })).toThrow(
            'VirtualScrollStrategy.attach({ elementFilter }): Invalid argument! Expected the \'elementFilter\' property to be a function or nothing'
        );

        // 8. Cannot attach the same strategy twice
        const attachedStrategy = createStrategy();
        attachedStrategy.attach(validOptions);
        expect(() => attachedStrategy.attach(validOptions)).toThrow(
            'VirtualScrollStrategy.attach(): The strategy can only by attached once!'
        );
        attachedStrategy.detach();
    });

    it('Should throw an error in dev mode when rendered DOM element count does not match expected renderCount.', async () => {
        const container = document.body.appendChild(document.createElement('div'));
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });

        strategy.attach({
            viewport: window,
            container,
            orientation: 'verticalTtb',
            dataLength: 3,
        });
        disposeBag.push(() => strategy.detach());

        await Awaiter.afterAnimationFrame();
        expect(strategy.renderCount).toBe(3);

        // Exposing only one element instead of three
        container.appendChild(document.createElement('div'));

        const caughtError = await new Promise<Error | null>((resolve) => {
            const onError = (event: ErrorEvent) => {
                event.preventDefault();
                window.removeEventListener('error', onError);
                resolve(event.error);
            };
            window.addEventListener('error', onError);

            strategy.onDomContentChanged();

            setTimeout(() => {
                window.removeEventListener('error', onError);
                resolve(null);
            }, 50);
        });

        expect(caughtError).toBeInstanceOf(Error);
        expect(caughtError?.message).toBe(
            'VirtualScrollStrategy.onDomContentChanged(): DOM mismatch! Expected 3 rendered elements, got 1.'
        );
    });

    it('Should throw an error in dev mode when attach() is called while already attached.', () => {
        const errorMessage = 'VirtualScrollStrategy.attach(): The strategy can only by attached once!';
        const container = document.body.appendChild(document.createElement('div'));
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });

        strategy.attach({
            viewport: window,
            container,
            orientation: 'verticalTtb',
            dataLength: 0,
        });

        expect(() => strategy.attach({
            viewport: window,
            container,
            orientation: 'verticalTtb',
            dataLength: 0,
        })).toThrow(errorMessage);

        strategy.detach();

        expect(() => strategy.attach({
            viewport: window,
            container,
            orientation: 'verticalTtb',
            dataLength: 0,
        })).not.toThrow(errorMessage);

        strategy.detach();
    });

    it('Should reactively update range calculations when bufferPx or recordLength getters change inside an owner.', async () => {
        const viewport = document.body.appendChild(document.createElement('div'));
        viewport.style.height = '400px';
        viewport.style.overflowY = 'auto';
        const container = viewport.appendChild(document.createElement('div'));

        const [bufferPx, setBufferPx] = createSignal(100);
        const [recordLength, setRecordLength] = createSignal(1);

        const strategy = inRoot(() => new _EstimatedRecordSizeStrategy({
            estimatedSize: 50,
            get bufferPx() { return bufferPx(); },
            get recordLength() { return recordLength(); },
        }));

        strategy.attach({
            viewport,
            container,
            orientation: 'verticalTtb',
            dataLength: 100,
        });
        disposeBag.push(() => strategy.detach());

        await Awaiter.asap();

        // Viewport 400px + buffer 100px = 500px -> 10 records * 1 = 10 item
        expect(strategy.renderCount).toBe(10);
        expect(strategy.contentSize).toBe(5000);

        // Increase bufferPx from 100 to 250 -> 400 + 250 = 650px -> 13 items
        setBufferPx(250);
        await Awaiter.asap();
        expect(strategy.renderCount).toBe(13);

        // Change recordLength from 1 to 2 (2-column grid -> 50 records * 50px = 2500px; 13 records * 2 = 26 items)
        setRecordLength(2);
        await Awaiter.asap();
        expect(strategy.contentSize).toBe(2500);
        expect(strategy.renderCount).toBe(26);
    });

    it('Should calculate initial metrics properly for empty and populated data sets.', async () => {
        const viewport = document.body.appendChild(document.createElement('div'));
        viewport.style.height = '300px';
        viewport.style.overflowY = 'auto';
        const container = viewport.appendChild(document.createElement('div'));

        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 60, bufferPx: 120, recordLength: 1 });
        strategy.attach({
            viewport,
            container,
            orientation: 'verticalTtb',
            dataLength: 0,
        });
        disposeBag.push(() => strategy.detach());

        await Awaiter.asap();
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(0);
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(0);

        // Change data length to 50 -> 50 * 60px = 3000px; visible window 300 + 120 = 420px -> 7 items
        strategy.onDataLengthChanged(50);
        await Awaiter.asap();

        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(7);
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(3000);
    });

    it('Should measure actual DOM item sizes including margins and borders while ignoring filtered elements.', async () => {
        const viewport = document.body.appendChild(document.createElement('div'));
        viewport.style.height = '400px';
        viewport.style.overflowY = 'auto';

        const container = viewport.appendChild(document.createElement('div'));
        container.style.display = 'flex';
        container.style.flexDirection = 'column';

        const expander = container.appendChild(document.createElement('div'));
        expander.style.height = '0px';
        expander.style.flexShrink = '0';

        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        strategy.attach({
            viewport,
            container,
            orientation: 'verticalTtb',
            dataLength: 2,
            elementFilter: (el) => el !== expander,
        });
        disposeBag.push(() => strategy.detach());

        await Awaiter.afterAnimationFrame();
        expect(strategy.renderCount).toBe(2);
        expect(strategy.contentSize).toBe(100); // estimated 2 * 50px

        // Item 0: height 70px + 2px top/bottom borders (4px) + 6px marginBottom = 80px (+30px compared to estimated 50px)
        const item0 = container.appendChild(document.createElement('div'));
        item0.style.boxSizing = 'border-box';
        item0.style.height = '74px';
        item0.style.borderTop = '2px solid black';
        item0.style.borderBottom = '2px solid black';
        item0.style.marginBottom = '6px';

        // Element 1: height 30px (-20px compared to estimated 50px)
        const item1 = container.appendChild(document.createElement('div'));
        item1.style.height = '30px';

        strategy.onDomContentChanged();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Total sum: +30 - 20 = +10px -> contentSize = 110px
        expect(strategy.contentSize).toBe(110);
    });

    it('Should update range and measure items when scrolling in verticalTtb orientation (recordLength = 1).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb">
                        {(item) => <div style={{ height: item % 2 === 0 ? '60px' : '40px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        // Viewport (300px) + buffer (100px) = 400px -> 8 items (avg 50px)
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(8);
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(2000);

        scrollElementTo(viewportEl, 'verticalTtb', 500);
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderCount).toBe(10);
        expect(strategy.renderOffset).toBe(400);
        expect(strategy.contentSize).toBe(2000);
    });

    it('Should update range and measure items when scrolling in verticalBtt orientation (recordLength = 1).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'column-reverse' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="verticalBtt">
                        {(item) => <div style={{ height: item % 2 === 0 ? '60px' : '40px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'verticalBtt', 0);
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(8);
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(2000);

        scrollElementTo(viewportEl, 'verticalBtt', 500);

        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderCount).toBe(10);
        expect(strategy.renderOffset).toBe(400);
        expect(strategy.contentSize).toBe(2000);
    });

    it('Should update range and measure items when scrolling in horizontalLtr orientation (recordLength = 1).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '100px', overflow: 'auto' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr">
                        {(item) => <div style={{ width: item % 2 === 0 ? '60px' : '40px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(8);
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(2000);

        scrollElementTo(viewportEl, 'horizontalLtr', 500);
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderCount).toBe(10);
        expect(strategy.renderOffset).toBe(400);
        expect(strategy.contentSize).toBe(2000);
    });

    it('Should update range and measure items when scrolling in horizontalRtl orientation (recordLength = 1).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ display: 'flex', 'flex-direction': 'row-reverse', width: '300px', height: '100px', overflow: 'auto' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalRtl">
                        {(item) => <div style={{ width: item % 2 === 0 ? '60px' : '40px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'horizontalRtl', 0);
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(8);
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(2000);

        scrollElementTo(viewportEl, 'horizontalRtl', 500);
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderCount).toBe(10);
        expect(strategy.renderOffset).toBe(400);
        expect(strategy.contentSize).toBe(2000);
    });

    it('Should dynamically update contentSize as items with non-average sizes are measured during scrolling (verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const spy = vitest.spyOn(strategy, 'onDomContentChanged');
        const items = Array.from({ length: 30 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto' }}
                >
                    {/* Every 3rd item is 80px (+30px above estimated 50px), others are 50px */}
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb">
                        {(item) => <div style={{ height: item % 3 === 0 ? '80px' : '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(spy).toHaveBeenCalledTimes(1);
        

        // Initially 8 items (0..7) are rendered: indices 0, 3, 6 are 80px (3 * +30px = +90px)
        // Initial estimated contentSize was 30 * 50 = 1500px -> measured becomes 1590px
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(8);
        expect(strategy.contentSize).toBe(1590);

        // Scroll down to 500px -> new slice covers indices 7..16 (indices 9, 12, 15 are 80px -> another 3 * +30px = +90px)
        scrollElementTo(viewportEl, 'verticalTtb', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(6);
        expect(strategy.contentSize).toBe(1680);
    });

    it('Should dynamically update contentSize as items with non-average sizes are measured during scrolling (verticalBtt).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 30 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'column-reverse' }}
                >
                    {/* Every 3rd item is 80px (+30px above estimated 50px), others are 50px */}
                    <VirtualFor each={items} strategy={strategy} orientation="verticalBtt">
                        {(item) => <div style={{ height: item % 3 === 0 ? '80px' : '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'verticalBtt', 0);
        await Awaiter.afterAnimationFrame();

        // Initially 8 items (0..7) are rendered: indices 0, 3, 6 are 80px (3 * +30px = +90px)
        // Initial estimated contentSize was 30 * 50 = 1500px -> measured becomes 1590px
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(8);
        expect(strategy.contentSize).toBe(1590);

        // Scroll upward to 500px -> new slice covers indices 6..15 (indices 9, 12, 15 are 80px -> another 3 * +30px = +90px)
        scrollElementTo(viewportEl, 'verticalBtt', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(6);
        expect(strategy.contentSize).toBe(1680);
    });

    it('Should dynamically update contentSize as items with non-average sizes are measured during scrolling (horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 30 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '100px', overflow: 'auto' }}
                >
                    {/* Every 3rd item is 80px (+30px above estimated 50px), others are 50px */}
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr">
                        {(item) => <div style={{ width: item % 3 === 0 ? '80px' : '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Initially 8 items (0..7) are rendered: indices 0, 3, 6 are 80px (3 * +30px = +90px)
        // Initial estimated contentSize was 30 * 50 = 1500px -> measured becomes 1590px
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(8);
        expect(strategy.contentSize).toBe(1590);

        // Scroll right to 500px -> new slice covers indices 6..15 (indices 9, 12, 15 are 80px -> another 3 * +30px = +90px)
        scrollElementTo(viewportEl, 'horizontalLtr', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(6);
        expect(strategy.contentSize).toBe(1680);
    });

    it('Should dynamically update contentSize as items with non-average sizes are measured during scrolling (horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 30 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '100px', overflow: 'auto', display: 'flex', 'flex-direction': 'row-reverse'  }}
                >
                    {/* Every 3rd item is 80px (+30px above estimated 50px), others are 50px */}
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalRtl">
                        {(item) => <div style={{ width: item % 3 === 0 ? '80px' : '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'horizontalRtl', 0);
        await Awaiter.afterAnimationFrame();

        // Initially 8 items (0..7) are rendered: indices 0, 3, 6 are 80px (3 * +30px = +90px)
        // Initial estimated contentSize was 30 * 50 = 1500px -> measured becomes 1590px
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(8);
        expect(strategy.contentSize).toBe(1590);

        // Scroll left to 500px -> new slice covers indices 6..15 (indices 9, 12, 15 are 80px -> another 3 * +30px = +90px)
        scrollElementTo(viewportEl, 'horizontalRtl', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(6);
        expect(strategy.contentSize).toBe(1680);
    });

    it('Should dynamically shrink contentSize and expand renderCount when items are smaller than estimated (verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        // 30 items * estimated 50px = 1500px initial contentSize
        const items = Array.from({ length: 30 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto' }}
                >
                    {/* Every item is 30px (-20px below estimated 50px) */}
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb">
                        {(item) => <div style={{ height: '30px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Initially estimated 8 items (400px / 50px), measured at 30px each -> 8 * -20px = -160px
        // contentSize shrinks from 1500px to 1340px, and totalDelta < 0 triggers re-calculation to fill the viewport (14 items * 30px = 420px -> 14 * -20px = -280px -> 1220px)
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(14);
        expect(strategy.contentSize).toBe(1220);

        // Scroll to the middle (scrollTop = 400):
        // offsetStart = 300px -> index 10 (300px), offsetEnd = 800px -> items 10..26 (17 items, indices 14..26 newly measured: 13 * -20px = -260px)
        // contentSize shrinks further from 1220px to 960px
        scrollElementTo(viewportEl, 'verticalTtb', 400);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(10);
        expect(strategy.contentSize).toBe(960);
    });

    it('Should dynamically shrink contentSize and expand renderCount when items are smaller than estimated (verticalBtt).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        // 30 items * estimated 50px = 1500px initial contentSize
        const items = Array.from({ length: 30 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'column-reverse' }}
                >
                    {/* Every item is 30px (-20px below estimated 50px) */}
                    <VirtualFor each={items} strategy={strategy} orientation="verticalBtt">
                        {(item) => <div style={{ height: '30px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'verticalBtt', 0);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Initially estimated 8 items (400px / 50px), measured at 30px each -> 8 * -20px = -160px
        // contentSize shrinks from 1500px to 1340px, and totalDelta < 0 triggers re-calculation to fill the viewport (14 items * 30px = 420px -> 14 * -20px = -280px -> 1220px)
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(14);
        expect(strategy.contentSize).toBe(1220);

        // Scroll to the middle (offset = 400):
        // offsetStart = 300px -> index 10 (300px), offsetEnd = 800px -> items 10..26 (17 items, indices 14..26 newly measured: 13 * -20px = -260px)
        // contentSize shrinks further from 1220px to 960px
        scrollElementTo(viewportEl, 'verticalBtt', 400);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(10);
        expect(strategy.contentSize).toBe(960);
    });

    it('Should dynamically shrink contentSize and expand renderCount when items are smaller than estimated (horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        // 30 items * estimated 50px = 1500px initial contentSize
        const items = Array.from({ length: 30 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '100px', overflow: 'auto' }}
                >
                    {/* Every item is 30px (-20px below estimated 50px) */}
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr">
                        {(item) => <div style={{ width: '30px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Initially estimated 8 items (400px / 50px), measured at 30px each -> 8 * -20px = -160px
        // contentSize shrinks from 1500px to 1340px, and totalDelta < 0 triggers re-calculation to fill the viewport (14 items * 30px = 420px -> 14 * -20px = -280px -> 1220px)
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(14);
        expect(strategy.contentSize).toBe(1220);

        // Scroll to the middle (scrollLeft = 400):
        // offsetStart = 300px -> index 10 (300px), offsetEnd = 800px -> items 10..26 (17 items, indices 14..26 newly measured: 13 * -20px = -260px)
        // contentSize shrinks further from 1220px to 960px
        scrollElementTo(viewportEl, 'horizontalLtr', 400);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(10);
        expect(strategy.contentSize).toBe(960);
    });

    it('Should dynamically shrink contentSize and expand renderCount when items are smaller than estimated (horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        // 30 items * estimated 50px = 1500px initial contentSize
        const items = Array.from({ length: 30 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '100px', overflow: 'auto', display: 'flex', 'flex-direction': 'row-reverse' }}
                >
                    {/* Every item is 30px (-20px below estimated 50px) */}
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalRtl">
                        {(item) => <div style={{ width: '30px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'horizontalRtl', 0);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Initially estimated 8 items (400px / 50px), measured at 30px each -> 8 * -20px = -160px
        // contentSize shrinks from 1500px to 1340px, and totalDelta < 0 triggers re-calculation to fill the viewport (14 items * 30px = 420px -> 14 * -20px = -280px -> 1220px)
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(14);
        expect(strategy.contentSize).toBe(1220);

        // Scroll to the middle (offset = 400):
        // offsetStart = 300px -> index 10 (300px), offsetEnd = 800px -> items 10..26 (17 items, indices 14..26 newly measured: 13 * -20px = -260px)
        // contentSize shrinks further from 1220px to 960px
        scrollElementTo(viewportEl, 'horizontalRtl', 400);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(10);
        expect(strategy.contentSize).toBe(960);
    });

    it('Should calculate record size as the maximum item size in a 3-item record including incomplete trailing records (recordLength = 3).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 3 });
        // 10 items -> 4 records:, [3,4,5], [6,7,8], [9] (incomplete trailing record of 1 item)
        const items = Array.from({ length: 10 }, (_, i) => i);
        const heights = [40, 90, 60, 50, 50, 50, 30, 40, 35, 70];

        render(
            () => (
                <VirtualScrollViewport style={{ height: '400px', overflow: 'auto' }}>
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="verticalTtb"
                        containerSetup={(container, expander) => {
                            container.style.display = 'grid';
                            container.style.gridTemplateColumns = 'repeat(3, 1fr)';
                            expander.style.gridColumn = '1 / -1';
                        }}
                    >
                        {/* Record 0: [40, 90, 60] -> max = 90px (+40px)
                            Record 1: [50, 50, 50] -> max = 50px (0px)
                            Record 2: [30, 40, 35] -> max = 40px (-10px)
                            Record 3 (trailing 1 item): [70] -> max = 70px (+20px) */}
                        {(item) => <div style={{ height: `${heights[item]}px` }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // All 10 items fit in viewport (400px + 100px = 500px > 250px)
        // Measured contentSize = 90 + 50 + 40 + 70 = 250px
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(10);
        expect(strategy.contentSize).toBe(250);
    });

    it('Should update range without jump-scrolling forward when scrolling down a 3-column grid (recordLength = 3)', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 3 });
        // 60 items -> 20 records * 50px = 1000px initial contentSize
        const items = Array.from({ length: 60 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={(el) => { viewportEl = el; }}
                    style={{ height: '300px', overflow: 'auto' }}
                >
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="verticalTtb"
                        containerSetup={(container, expander) => {
                            container.style.display = 'grid';
                            container.style.gridTemplateColumns = 'repeat(3, 1fr)';
                            container.style.alignContent = 'start';
                            expander.style.gridColumn = '1 / -1';
                        }}
                    >
                        {/* Record 6 (items 18, 19, 20) starts at 300px (above scrollTop = 400px); item 19 is 80px (+30px) */}
                        {(item) => <div style={{ height: item === 19 ? '80px' : '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Initially: viewport (300) + buffer (100) = 400px -> 8 records * 3 = 24 items
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(24);
        expect(strategy.contentSize).toBe(1030);

        // Scroll to 400px -> offsetStart = 300px (record 6, startIndex = 18, renderOffset = 300px)
        scrollElementTo(viewportEl, 'verticalTtb', 400);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(18);
        expect(strategy.renderOffset).toBe(300);
        // Record 6 (at 300px < 400px) grew by +30px -> scrollTop anchored from 400 to 430, contentSize = 1030px
        expect(getElementScrollOffset(viewportEl, 'verticalTtb')).toBe(400);
        expect(strategy.contentSize).toBe(1030);
    });

    it('Should scroll horizontally in a 3-row grid (recordLength = 3, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 3 });
        const items = Array.from({ length: 60 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={(el) => { viewportEl = el; }}
                    style={{ width: '300px', height: '150px', overflow: 'auto' }}
                >
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="horizontalLtr"
                        containerSetup={(container, expander) => {
                            container.style.display = 'grid';
                            container.style.gridAutoFlow = 'column';
                            container.style.gridTemplateRows = 'repeat(3, 50px)';
                            container.style.justifyContent = 'start'
                            expander.style.gridRow = '1 / -1';
                        }}
                    >
                        {(item) => <div style={{ width: '50px', height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(24);
        expect(strategy.contentSize).toBe(1000);

        scrollElementTo(viewportEl, 'horizontalLtr', 400);
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(18);
        expect(strategy.renderOffset).toBe(300);
    });

    it('Should calculate record size as the maximum item size in a 4-item record including incomplete trailing records (recordLength = 4).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 4 });
        // 10 items -> 3 records: (0, 1, 2, 3), (4, 5, 6, 7), (8, 9) (incomplete trailing record of 2 items)
        const items = Array.from({ length: 10 }, (_, i) => i);
        const heights = Array.of(40, 85, 60, 50, 30, 45, 35, 40, 75, 55);

        render(
            () => (
                <VirtualScrollViewport style={{ height: '400px', overflow: 'auto' }}>
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="verticalTtb"
                        containerSetup={(container, expander) => {
                            container.style.display = 'grid';
                            container.style.gridTemplateColumns = 'repeat(4, 1fr)';
                            container.style.alignContent = 'start';
                            expander.style.gridColumn = '1 / -1';
                        }}
                    >
                        {/* Record 0: (40, 85, 60, 50) -> max = 85px (+35px)
                            Record 1: (30, 45, 35, 40) -> max = 45px (-5px)
                            Record 2 (trailing 2 items): (75, 55) -> max = 75px (+25px) */}
                        {(item) => <div style={{ height: `${heights.at(item)}px` }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Measured contentSize = 85 + 45 + 75 = 205px
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(10);
        expect(strategy.contentSize).toBe(205);
    });

    it('Should update range without jump-scrolling forward and anchor scroll offset when scrolling backward in a 4-column grid (recordLength = 4).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 4 });
        // 120 items -> 30 records * 50px = 1500px initial contentSize
        const items = Array.from({ length: 120 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto' }}
                >
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="verticalTtb"
                        containerSetup={(container, expander) => {
                            container.style.display = 'grid';
                            container.style.gridTemplateColumns = 'repeat(4, 1fr)';
                            container.style.alignContent = 'start';
                            expander.style.gridColumn = '1 / -1';
                        }}
                    >
                        {/* Record 8 (items 32, 33, 34, 35) starts at 400px; item 34 is 90px (+40px above estimated 50px) */}
                        {(item) => <div style={{ height: item === 34 ? '90px' : '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        // 1. Jump straight to bottom area (scrollTop = 1000) so record 8 (at 400px) stays unmeasured
        scrollElementTo(viewportEl, 'verticalTtb', 1000);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(getElementScrollOffset(viewportEl, 'verticalTtb')).toBe(1000);

        // 2. Scroll backward (upward) to 500px -> offsetStart = 400px (record 8, startIndex = 32, renderOffset = 400px)
        scrollElementTo(viewportEl, 'verticalTtb', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(32);
        expect(strategy.renderOffset).toBe(400);
        // Record 8 (at 400px < 500px) measured at 90px (+40px) while scrolling backward -> anchored to 540px
        expect(getElementScrollOffset(viewportEl, 'verticalTtb')).toBe(540);
        expect(strategy.contentSize).toBe(1540);
    });

    it('Should update range without jump-scrolling forward and anchor scroll offset when scrolling backward in a 4-row grid (recordLength = 4, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 4 });
        // 120 items -> 30 records * 50px = 1500px initial contentSize
        const items = Array.from({ length: 120 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '200px', overflow: 'auto' }}
                >
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="horizontalLtr"
                        containerSetup={(container, expander) => {
                            container.style.display = 'grid';
                            container.style.gridAutoFlow = 'column';
                            container.style.gridTemplateRows = 'repeat(4, 1fr)';
                            container.style.justifyContent = 'start';
                            expander.style.gridRow = '1 / -1';
                        }}
                    >
                        {/* Record 8 (items 32, 33, 34, 35) starts at 400px; item 34 is 90px wide (+40px above estimated 50px) */}
                        {(item) => <div style={{ width: item === 34 ? '90px' : '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        // 1. Jump straight to right area (scrollLeft = 1000) so record 8 (at 400px) stays unmeasured
        scrollElementTo(viewportEl, 'horizontalLtr', 1000);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(getElementScrollOffset(viewportEl, 'horizontalLtr')).toBe(1000);

        // 2. Scroll backward (leftward) to 500px -> offsetStart = 400px (record 8, startIndex = 32, renderOffset = 400px)
        scrollElementTo(viewportEl, 'horizontalLtr', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(32);
        expect(strategy.renderOffset).toBe(400);
        // Record 8 (at 400px < 500px) measured at 90px (+40px) while scrolling backward -> anchored to 540px
        expect(getElementScrollOffset(viewportEl, 'horizontalLtr')).toBe(540);
        expect(strategy.contentSize).toBe(1540);
    });

    it('Should anchor scroll offset when scrolling backward past a taller item (recordLength = 1, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb">
                        {(item) => <div style={{ height: item === 8 ? '90px' : '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        // Jump straight to 1000px so item 8 (at 400px) stays unmeasured
        scrollElementTo(viewportEl, 'verticalTtb', 1000);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Scroll backward to 500px -> item 8 (at 400px < 500px) is measured at 90px (+40px) -> anchored to 540px
        scrollElementTo(viewportEl, 'verticalTtb', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(getElementScrollOffset(viewportEl, 'verticalTtb')).toBe(540);
        expect(strategy.contentSize).toBe(2040);
    });

    it('Should anchor scroll offset when scrolling backward past a taller item (recordLength = 1, verticalBtt).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'column-reverse' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="verticalBtt">
                        {(item) => <div style={{ height: item === 8 ? '90px' : '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'verticalBtt', 0);
        await Awaiter.afterAnimationFrame();

        scrollElementTo(viewportEl, 'verticalBtt', 1000);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        scrollElementTo(viewportEl, 'verticalBtt', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(getElementScrollOffset(viewportEl, 'verticalBtt')).toBe(540);
        expect(strategy.contentSize).toBe(2040);
    });

    it('Should anchor scroll offset when scrolling backward past a wider item (recordLength = 1, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '100px', overflow: 'auto' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr">
                        {(item) => <div style={{ width: item === 8 ? '90px' : '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        scrollElementTo(viewportEl, 'horizontalLtr', 1000);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        scrollElementTo(viewportEl, 'horizontalLtr', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(getElementScrollOffset(viewportEl, 'horizontalLtr')).toBe(540);
        expect(strategy.contentSize).toBe(2040);
    });

    it('Should anchor scroll offset when scrolling backward past a wider item (recordLength = 1, horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '100px', overflow: 'auto', display: 'flex', 'flex-direction': 'row-reverse' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalRtl">
                        {(item) => <div style={{ width: item === 8 ? '90px' : '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'horizontalRtl', 0);
        await Awaiter.afterAnimationFrame();

        scrollElementTo(viewportEl, 'horizontalRtl', 1000);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        scrollElementTo(viewportEl, 'horizontalRtl', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(getElementScrollOffset(viewportEl, 'horizontalRtl')).toBe(540);
        expect(strategy.contentSize).toBe(2040);
    });

    it('Should anchor scroll offset when scrolling backward past a taller record (recordLength = 3).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 3 });
        const items = Array.from({ length: 90 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto' }}
                >
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="verticalTtb"
                        containerSetup={(container, expander) => {
                            container.style.display = 'grid';
                            container.style.gridTemplateColumns = 'repeat(3, 1fr)';
                            container.style.alignContent = 'start';
                            expander.style.gridColumn = '1 / -1';
                        }}
                    >
                        {(item) => <div style={{ height: item === 25 ? '90px' : '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        scrollElementTo(viewportEl, 'verticalTtb', 1000);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        scrollElementTo(viewportEl, 'verticalTtb', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(getElementScrollOffset(viewportEl, 'verticalTtb')).toBe(540);
        expect(strategy.contentSize).toBe(1540);
    });

    it('Should anchor scroll offset when scrolling backward past a taller record (recordLength = 4).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 4 });
        const items = Array.from({ length: 120 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto' }}
                >
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="verticalTtb"
                        containerSetup={(container, expander) => {
                            container.style.display = 'grid';
                            container.style.gridTemplateColumns = 'repeat(4, 1fr)';
                            container.style.alignContent = 'start';
                            expander.style.gridColumn = '1 / -1';
                        }}
                    >
                        {(item) => <div style={{ height: item === 34 ? '90px' : '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        scrollElementTo(viewportEl, 'verticalTtb', 1000);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        scrollElementTo(viewportEl, 'verticalTtb', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(getElementScrollOffset(viewportEl, 'verticalTtb')).toBe(540);
        expect(strategy.contentSize).toBe(1540);
    });

    it('Should expand renderCount and contentSize when data length increases below viewportSize + 2 * bufferPx.', async () => {
        const viewport = document.body.appendChild(document.createElement('div'));
        viewport.style.height = '300px';
        viewport.style.overflowY = 'auto';
        const container = viewport.appendChild(document.createElement('div'));

        // Threshold: viewportSize (300) + 2 * bufferPx (200) = 500px
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        strategy.attach({
            viewport,
            container,
            orientation: 'verticalTtb',
            dataLength: 3, // 3 * 50 = 150px (< 500px threshold)
        });
        disposeBag.push(() => strategy.detach());

        await Awaiter.asap();
        expect(strategy.renderCount).toBe(3);
        expect(strategy.contentSize).toBe(150);

        // Increase to 9 items -> 9 * 50 = 450px (still within 300 + 100 = 400px window -> 8 rendered)
        strategy.onDataLengthChanged(9);
        await Awaiter.asap();

        expect(strategy.renderCount).toBe(8);
        expect(strategy.contentSize).toBe(450);
    });

    it('Should fast-path contentSize update without changing renderCount when data length increases above viewportSize + 2 * bufferPx.', async () => {
        const viewport = document.body.appendChild(document.createElement('div'));
        viewport.style.height = '300px';
        viewport.style.overflowY = 'auto';
        const container = viewport.appendChild(document.createElement('div'));

        // Threshold: viewportSize (300) + 2 * bufferPx (200) = 500px
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 2 });
        strategy.attach({
            viewport,
            container,
            orientation: 'verticalTtb',
            dataLength: 30, // 15 records * 50px = 750px (>= 500px threshold)
        });
        disposeBag.push(() => strategy.detach());

        await Awaiter.asap();
        expect(strategy.renderCount).toBe(16); // 8 records * 2
        expect(strategy.contentSize).toBe(750);

        // Append 20 more items (10 records * 50px = +500px) -> contentSize jumps synchronously without re-rendering window
        strategy.onDataLengthChanged(50);

        expect(strategy.renderCount).toBe(16);
        expect(strategy.contentSize).toBe(1250);
    });

    it('Should truncate cached record sizes and recalculate range when data length shrinks.', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const [items, setItems] = createSignal(Array.from({ length: 30 }, (_, i) => i));
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto' }}
                >
                    <VirtualFor each={items()} strategy={strategy} orientation="verticalTtb">
                        {(item) => <div style={{ height: '80px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        // Scroll down to 1000px and measure items there
        scrollElementTo(viewportEl, 'verticalTtb', 1000);
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBeGreaterThan(0);

        // Shrink data array to 4 items (each measured at 80px -> 4 * 80px = 320px)
        setItems([0, 1, 2, 3]);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(4);
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(320);
    });

    it('Should calculate metrics and update range when scrolling the browser window (verticalTtb).', async () => {
        // Window viewport height is 720px (set in beforeAll)
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="verticalTtb">
                    {(item) => <div style={{ height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        // Viewport (720px) + buffer (100px) = 820px -> 9 items (0..8)
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(9);
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(4000);

        // Scroll window down by 1000px -> offsetStart = 900px (item 9, renderOffset = 900px)
        scrollWindowTo('verticalTtb', 1000);
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(9);
        expect(strategy.renderOffset).toBe(900);
        expect(strategy.contentSize).toBe(4000);
    });

    it('Should calculate metrics and update range when scrolling the browser window (horizontalLtr).', async () => {
        // Window viewport width is 1280px (set in beforeAll)
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr">
                    {(item) => <div style={{ width: '100px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        // Viewport (1280px) + buffer (100px) = 1380px -> 14 items (0..13)
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(14);
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(4000);

        // Scroll window right by 1000px -> offsetStart = 900px (item 9, renderOffset = 900px)
        scrollWindowTo('horizontalLtr', 1000);
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(9);
        expect(strategy.renderOffset).toBe(900);
        expect(strategy.contentSize).toBe(4000);
    });

    it('Should calculate metrics and update range when scrolling the browser window (horizontalRtl).', async () => {
        // Window viewport width is 1280px (set in beforeAll)
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        document.documentElement.dir = 'rtl';

        render(
            () => (
                <VirtualFor
                    containerSetup={(container, expander) => {
                        container.style.display = 'flex';
                        container.style.flexDirection = 'row';
                        container.style.flexShrink = '0';
                        container.style.overflowX = 'hidden';
                        expander.style.flexShrink = '0';
                    }}
                    each={items}
                    strategy={strategy}
                    orientation="horizontalRtl"
                >
                    {(item) => <div style={{ width: '100px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollWindowTo('horizontalRtl', 0);
        await Awaiter.afterAnimationFrame();

        // Viewport (1280px) + buffer (100px) = 1380px -> 14 items (0..13)
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(14);
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(4000);

        // Scroll window left by 1000px -> offsetStart = 900px (item 9, renderOffset = 900px)
        scrollWindowTo('horizontalRtl', 1000);
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(9);
        expect(strategy.renderOffset).toBe(900);
        expect(strategy.contentSize).toBe(4000);
    });

    it('Should anchor window scroll offset when scrolling backward past a taller item (Window viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="verticalTtb">
                    {/* Item 9 starts at 900px and is 160px tall (+60px above estimated 100px) */}
                    {(item) => <div style={{ height: item === 9 ? '160px' : '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        // 1. Jump straight to 2000px so item 9 (at 900px) stays unmeasured
        scrollWindowTo('verticalTtb', 2000);
        await Awaiter.afterAnimationFrame();

        // 2. Scroll backward to 1000px -> item 9 (at 900px < 1000px) is measured at 160px (+60px) -> anchored to 1060px
        scrollWindowTo('verticalTtb', 1000);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(getWindowScrollOffset('verticalTtb')).toBe(1060);
        expect(strategy.contentSize).toBe(4060);
    });

    it('Should anchor window scroll offset when scrolling backward past a wider item (Window viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr">
                    {/* Item 15 starts at 1500px (outside initial 0..13 slice) and is 160px wide (+60px above estimated 100px) */}
                    {(item) => <div style={{ width: item === 15 ? '160px' : '100px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        // 1. Jump straight to 2500px so item 15 (at 1500px) stays unmeasured
        scrollWindowTo('horizontalLtr', 2500);
        await Awaiter.afterAnimationFrame();

        // 2. Scroll backward to 1600px -> item 15 (at 1500px < 1600px) is measured at 160px (+60px) -> anchored to 1660px
        scrollWindowTo('horizontalLtr', 1600);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(getWindowScrollOffset('horizontalLtr')).toBe(1660);
        expect(strategy.contentSize).toBe(4060);
    });

    it('Should anchor window scroll offset when scrolling backward past a wider item (Window viewport, horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        document.documentElement.dir = 'rtl';

        render(
            () => (
                <VirtualFor 
                    containerSetup={(container, expander) => {
                        container.style.display = 'flex';
                        container.style.flexDirection = 'row';
                        container.style.flexShrink = '0';
                        container.style.overflowX = 'hidden';
                        expander.style.flexShrink = '0';
                    }}
                    each={items}
                    strategy={strategy}
                    orientation="horizontalRtl"
                >
                    {/* Item 15 starts at 1500px (outside initial 0..13 slice) and is 160px wide (+60px above estimated 100px) */}
                    {(item) => <div style={{ width: item === 15 ? '160px' : '100px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollWindowTo('horizontalRtl', 0);
        await Awaiter.afterAnimationFrame();

        // 1. Jump straight to 2500px so item 15 (at 1500px) stays unmeasured
        scrollWindowTo('horizontalRtl', 2500);
        await Awaiter.afterAnimationFrame();

        // 2. Scroll backward to 1600px -> item 15 (at 1500px < 1600px) is measured at 160px (+60px) -> anchored to 1660px
        scrollWindowTo('horizontalRtl', 1600);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(getWindowScrollOffset('horizontalRtl')).toBe(1660);
        expect(strategy.contentSize).toBe(4060);
    });

    it('Should recalculate renderCount when the browser window is resized in the main axis (Window viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="verticalTtb">
                    {(item) => <div style={{ height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        // At 720px height: 720 + 100 = 820px -> 9 items
        expect(strategy.renderCount).toBe(9);

        try {
            // Shrink window height to 400px -> 400 + 100 = 500px -> 5 items
            await page.viewport(1280, 1100);
            await Awaiter.afterAnimationFrame();

            expect(strategy.renderCount).toBe(12);
        } finally {
            await page.viewport(1280, 720);
        }
    });

    it('Should recalculate renderCount when the browser window expands in the main axis (Window viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr">
                    {(item) => <div style={{ width: '100px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        // At 1280px width: 1280 + 100 = 1380px -> 14 items
        expect(strategy.renderCount).toBe(14);

        try {
            // Expand window width to 1680px -> 1680 + 100 = 1780px -> 18 items
            await page.viewport(1680, 720);
            await Awaiter.afterAnimationFrame();

            expect(strategy.renderCount).toBe(18);
        } finally {
            await page.viewport(1280, 720);
        }
    });

    it('Should recalculate renderCount when the browser window expands in the main axis (Window viewport, horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        document.documentElement.dir = 'rtl';

        render(
            () => (
                <VirtualFor
                    containerSetup={(container, expander) => {
                        container.style.display = 'flex';
                        container.style.flexDirection = 'row';
                        container.style.flexShrink = '0';
                        container.style.overflowX = 'hidden';
                        expander.style.flexShrink = '0';
                    }}
                    each={items}
                    strategy={strategy}
                    orientation="horizontalRtl"
                >
                    {(item) => <div style={{ width: '100px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollWindowTo('horizontalRtl', 0);
        await Awaiter.afterAnimationFrame();

        // At 1280px width: 1280 + 100 = 1380px -> 14 items
        expect(strategy.renderCount).toBe(14);

        try {
            // Expand window width to 1680px -> 1680 + 100 = 1780px -> 18 items
            await page.viewport(1680, 720);
            await Awaiter.afterAnimationFrame();

            expect(strategy.renderCount).toBe(18);
        } finally {
            await page.viewport(1280, 720);
        }
    });

    it('Should recalculate renderCount when an element viewport expands in the main axis (verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb">
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        // At 300px height + 100px buffer = 400px -> 8 items
        expect(strategy.renderCount).toBe(8);

        // Expand viewport height to 600px -> 600px + 100px = 700px -> 14 items
        viewportEl.style.height = '600px';
        await Awaiter.afterAnimationFrame();

        expect(strategy.renderCount).toBe(14);
    });

    it('Should recalculate renderCount when an element viewport expands in the main axis (verticalBtt).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'column-reverse' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="verticalBtt">
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'verticalBtt', 0);
        await Awaiter.afterAnimationFrame();

        // At 300px height + 100px buffer = 400px -> 8 items
        expect(strategy.renderCount).toBe(8);

        // Expand viewport height to 600px -> 600px + 100px = 700px -> 14 items
        viewportEl.style.height = '600px';
        await Awaiter.afterAnimationFrame();

        expect(strategy.renderCount).toBe(14);
    });

    it('Should recalculate renderCount when an element viewport expands in the main axis (horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '320px', overflow: 'auto' }}
                >
                    <VirtualFor
                        containerSetup={(container, expander) => {
                            expander.style.gridRow = '1/-1';
                            container.style.display = 'grid';
                            container.style.gridAutoFlow = 'column';
                            container.style.justifyContent = 'start';
                        }} 
                        each={items}
                        strategy={strategy}
                        orientation="horizontalLtr"
                    >
                        {(item) => <div style={{ width: '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        // At 300px width + 100px buffer = 400px -> 8 items
        expect(strategy.renderCount).toBe(8);

        // Expand viewport width to 600px -> 600px + 100px = 700px -> 14 items
        viewportEl.style.width = '600px';
        await Awaiter.afterAnimationFrame();

        expect(strategy.renderCount).toBe(14);
    });

    it('Should recalculate renderCount when an element viewport expands in the main axis (horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '100px', overflow: 'auto', display: 'flex', 'flex-direction': 'row-reverse' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalRtl">
                        {(item) => <div style={{ width: '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'horizontalRtl', 0);
        await Awaiter.afterAnimationFrame();

        // At 300px width + 100px buffer = 400px -> 8 items
        expect(strategy.renderCount).toBe(8);

        // Expand viewport width to 600px -> 600px + 100px = 700px -> 14 items
        viewportEl.style.width = '600px';
        await Awaiter.afterAnimationFrame();

        expect(strategy.renderCount).toBe(14);
    });

    it('Should re-measure and update contentSize when the container resizes in the cross axis (verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        // 20 items * estimated 100px = 2000px initial contentSize
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '200px', height: '300px', overflow: 'auto' }}
                >
                    {/* With aspect-ratio: 2 / 1, item height equals half of container width */}
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb">
                        {(item) => <div style={{ width: '100%', 'aspect-ratio': '2 / 1' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        // At 200px width, each item is 100px tall (matches estimatedSize = 100px) -> 4 items rendered, contentSize = 2000px
        expect(strategy.renderCount).toBe(4);
        expect(strategy.contentSize).toBe(2000);

        // Expand cross-axis width from 200px to 400px -> items become 200px tall (+100px each)
        viewportEl.style.width = '400px';
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 4 rendered items grew from 100px to 200px (+400px total) -> contentSize = 2400px
        expect(strategy.contentSize).toBe(2400);
    });

    it('Should re-measure and update contentSize when the container resizes in the cross axis (verticalBtt).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        // 20 items * estimated 100px = 2000px initial contentSize
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '200px', height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'column-reverse' }}
                >
                    {/* With aspect-ratio: 2 / 1, item height equals half of container width */}
                    <VirtualFor each={items} strategy={strategy} orientation="verticalBtt">
                        {(item) => <div style={{ width: '100%', 'aspect-ratio': '2 / 1' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'verticalBtt', 0);
        await Awaiter.afterAnimationFrame();

        // At 200px width, each item is 100px tall (matches estimatedSize = 100px) -> 4 items rendered, contentSize = 2000px
        expect(strategy.renderCount).toBe(4);
        expect(strategy.contentSize).toBe(2000);

        // Expand cross-axis width from 200px to 400px -> items become 200px tall (+100px each)
        viewportEl.style.width = '400px';
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 4 rendered items grew from 100px to 200px (+400px total) -> contentSize = 2400px
        expect(strategy.contentSize).toBe(2400);
    });

    it('Should re-measure and update contentSize when the container resizes in the cross axis (horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        // 20 items * estimated 100px = 2000px initial contentSize
        const items = Array.from({ length: 20 }, (_, i) => i);
        let containerEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    style={{ width: '300px', height: '500px', overflow: 'auto', display: 'flex', 'align-items': 'flex-start' }}
                >
                    {/* With aspect-ratio: 1 / 2, item width equals half of container height */}
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="horizontalLtr"
                        containerSetup={(container, expander) => {
                            containerEl = container;
                            container.style.display = 'flex';
                            container.style.flexDirection = 'row';
                            container.style.flexShrink = '0';
                            container.style.height = '200px';
                            expander.style.flexShrink = '0';
                        }}
                    >
                        {(item) => <div style={{ height: '100%', 'aspect-ratio': '1 / 2' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        // At 200px container height, each item is 100px wide -> 4 items rendered, contentSize = 2000px
        expect(strategy.renderCount).toBe(4);
        expect(strategy.contentSize).toBe(2000);

        // Expand container cross-axis height from 200px to 400px -> items become 200px wide (+100px each)
        containerEl.style.height = '400px';
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 4 rendered items grew from 100px to 200px (+400px total) -> contentSize = 2400px
        expect(strategy.contentSize).toBe(2400);
    });

    it('Should re-measure and update contentSize when the container resizes in the cross axis (horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        // 20 items * estimated 100px = 2000px initial contentSize
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let containerEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '500px', overflow: 'auto', display: 'flex', 'flex-direction': 'row-reverse', 'align-items': 'flex-start' }}
                >
                    {/* With aspect-ratio: 1 / 2, item width equals half of container height */}
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="horizontalRtl"
                        containerSetup={(container, expander) => {
                            containerEl = container;
                            container.style.display = 'flex';
                            container.style.flexDirection = 'row-reverse';
                            container.style.flexShrink = '0';
                            container.style.height = '200px';
                            expander.style.flexShrink = '0';
                        }}
                    >
                        {(item) => <div style={{ height: '100%', 'aspect-ratio': '1 / 2' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'horizontalRtl', 0);
        await Awaiter.afterAnimationFrame();

        // At 200px container height, each item is 100px wide -> 4 items rendered, contentSize = 2000px
        expect(strategy.renderCount).toBe(4);
        expect(strategy.contentSize).toBe(2000);

        // Expand container cross-axis height from 200px to 400px -> items become 200px wide (+100px each)
        containerEl.style.height = '400px';
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 4 rendered items grew from 100px to 200px (+400px total) -> contentSize = 2400px
        expect(strategy.contentSize).toBe(2400);
    });

    it('Should re-measure and update contentSize when an element viewport resizes in the cross axis (verticalBtt).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        // 20 items * estimated 100px = 2000px initial contentSize
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '200px', height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'column-reverse' }}
                >
                    {/* With aspect-ratio: 2 / 1, item height equals half of container width */}
                    <VirtualFor each={items} strategy={strategy} orientation="verticalBtt">
                        {(item) => <div style={{ width: '100%', 'aspect-ratio': '2 / 1' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'verticalBtt', 0);
        await Awaiter.afterAnimationFrame();

        // At 200px width, each item is 100px tall -> 4 items fit in 300px + 100px = 400px, contentSize = 2000px
        expect(strategy.renderCount).toBe(4);
        expect(strategy.contentSize).toBe(2000);

        // Expand viewport width (cross-axis) from 200px to 400px -> items become 200px tall (+100px each)
        viewportEl.style.width = '400px';
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 4 rendered items grew from 100px to 200px (+400px total) -> contentSize = 2400px
        expect(strategy.contentSize).toBe(2400);
    });

    it('Should re-measure and update contentSize when an element viewport resizes in the cross axis (horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        // 20 items * estimated 100px = 2000px initial contentSize
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '200px', overflow: 'auto', display: 'flex' }}
                >
                    {/* With aspect-ratio: 1 / 2, item width equals half of container height */}
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr">
                        {(item) => <div style={{ height: '100%', 'aspect-ratio': '1 / 2' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        // At 200px height, each item is 100px wide -> 4 items fit in 300px + 100px = 400px, contentSize = 2000px
        expect(strategy.renderCount).toBe(4);
        expect(strategy.contentSize).toBe(2000);

        // Expand viewport height (cross-axis) from 200px to 400px -> items become 200px wide (+100px each)
        viewportEl.style.height = '400px';
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 4 rendered items grew from 100px to 200px (+400px total) -> contentSize = 2400px
        expect(strategy.contentSize).toBe(2400);
    });

    it('Should re-measure and update contentSize when an element viewport resizes in the cross axis (horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        // 20 items * estimated 100px = 2000px initial contentSize
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '200px', overflow: 'auto', display: 'flex', 'flex-direction': 'row-reverse' }}
                >
                    {/* With aspect-ratio: 1 / 2, item width equals half of container height */}
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalRtl">
                        {(item) => <div style={{ height: '100%', 'aspect-ratio': '1 / 2' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'horizontalRtl', 0);
        await Awaiter.afterAnimationFrame();

        // At 200px height, each item is 100px wide -> 4 items fit in 300px + 100px = 400px, contentSize = 2000px
        expect(strategy.renderCount).toBe(4);
        expect(strategy.contentSize).toBe(2000);

        // Expand viewport height (cross-axis) from 200px to 400px -> items become 200px wide (+100px each)
        viewportEl.style.height = '400px';
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 4 rendered items grew from 100px to 200px (+400px total) -> contentSize = 2400px
        expect(strategy.contentSize).toBe(2400);
    });

    it('Should re-measure and update contentSize when the browser window resizes in the cross axis (Window viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        // 20 items * estimated 100px = 2000px initial contentSize
        const items = Array.from({ length: 20 }, (_, i) => i);
        const host = document.body.appendChild(document.createElement('div'));
        host.style.width = '100%';

        try {
            // Start with 400x720 window -> cross-axis width is 400px
            await page.viewport(400, 720);

            render(
                () => (
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb">
                        {/* With aspect-ratio: 4 / 1, item height equals 1/4 of container width */}
                        {(item) => <div style={{ width: '100%', 'aspect-ratio': '4 / 1' }}>{item}</div>}
                    </VirtualFor>
                ),
                host
            );

            await Awaiter.afterAnimationFrame();

            // At 400x720: viewport (720) + buffer (100) = 820px -> 9 items (9 * 100px = 900px), contentSize = 2000px
            expect(strategy.renderCount).toBe(9);
            expect(strategy.contentSize).toBe(2000);

            // Expand window width (cross-axis) from 400px to 800px -> items become 200px tall (+100px each)
            await page.viewport(800, 720);
            await Awaiter.afterAnimationFrame();
            await Awaiter.afterAnimationFrame();

            // 9 rendered items grew from 100px to 200px (+900px total) -> contentSize = 2900px
            expect(strategy.contentSize).toBe(2900);
        } finally {
            await page.viewport(1280, 720);
        }
    });

    it('Should re-measure and update contentSize when the browser window resizes in the cross axis (Window viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        // 30 items * estimated 100px = 3000px initial contentSize
        const items = Array.from({ length: 30 }, (_, i) => i);
        const host = document.body.appendChild(document.createElement('div'));
        host.style.height = '100vh';

        try {
            // Start with 1280x200 window -> cross-axis height is 200px
            await page.viewport(1280, 200);

            render(
                () => (
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="horizontalLtr"
                        containerSetup={(container, expander) => {
                            container.style.display = 'flex';
                            container.style.flexDirection = 'row';
                            container.style.height = '100%';
                            expander.style.flexShrink = '0';
                        }}
                    >
                        {/* With aspect-ratio: 1 / 2, item width equals half of container height */}
                        {(item) => <div style={{ height: '100%', 'aspect-ratio': '1 / 2' }}>{item}</div>}
                    </VirtualFor>
                ),
                host
            );

            await Awaiter.afterAnimationFrame();

            // At 1280x200: viewport (1280) + buffer (100) = 1380px -> 14 items (14 * 100px = 1400px), contentSize = 3000px
            expect(strategy.renderCount).toBe(14);
            expect(strategy.contentSize).toBe(3000);

            // Expand window height (cross-axis) from 200px to 400px -> items become 200px wide (+100px each)
            await page.viewport(1280, 400);
            await Awaiter.afterAnimationFrame();
            await Awaiter.afterAnimationFrame();

            // 14 rendered items grew from 100px to 200px (+1400px total) -> contentSize = 4400px
            expect(strategy.contentSize).toBe(4400);
        } finally {
            await page.viewport(1280, 720);
        }
    });

    it('Should re-measure and update contentSize when the browser window resizes in the cross axis (Window viewport, horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        // 30 items * estimated 100px = 3000px initial contentSize
        const items = Array.from({ length: 30 }, (_, i) => i);
        const host = document.body.appendChild(document.createElement('div'));
        host.style.height = '100vh';
        document.documentElement.dir = 'rtl';

        try {
            // Start with 1280x200 window -> cross-axis height is 200px
            await page.viewport(1280, 200);

            render(
                () => (
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="horizontalRtl"
                        containerSetup={(container, expander) => {
                            container.style.display = 'flex';
                            container.style.flexDirection = 'row';
                            container.style.flexShrink = '0';
                            container.style.overflowX = 'hidden';
                            container.style.height = '100%';
                            expander.style.flexShrink = '0';
                        }}
                    >
                        {/* With aspect-ratio: 1 / 2, item width equals half of container height */}
                        {(item) => <div style={{ height: '100%', 'aspect-ratio': '1 / 2' }}>{item}</div>}
                    </VirtualFor>
                ),
                host
            );

            await Awaiter.afterAnimationFrame();
            scrollWindowTo('horizontalRtl', 0);
            await Awaiter.afterAnimationFrame();

            // At 1280x200: viewport (1280) + buffer (100) = 1380px -> 14 items (14 * 100px = 1400px), contentSize = 3000px
            expect(strategy.renderCount).toBe(14);
            expect(strategy.contentSize).toBe(3000);

            // Expand window height (cross-axis) from 200px to 400px -> items become 200px wide (+100px each)
            await page.viewport(1280, 400);
            await Awaiter.afterAnimationFrame();
            await Awaiter.afterAnimationFrame();

            // 14 rendered items grew from 100px to 200px (+1400px total) -> contentSize = 4400px
            expect(strategy.contentSize).toBe(4400);
        } finally {
            await page.viewport(1280, 720);
        }
    });

    it('Should not trigger redundant range recalculations when only contentSize changes in the main axis.', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '300px', overflow: 'auto' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb">
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        expect(strategy.renderCount).toBe(8);
        expect(strategy.contentSize).toBe(2000);

        const updateSpy = vi.spyOn((strategy as any)._updateTask, 'callback');

        // Appending items changes container height (contentSize) via ResizeObserver without changing cross-axis or viewport size
        strategy.onDataLengthChanged(60);
        await Awaiter.afterAnimationFrame();

        expect(updateSpy).not.toHaveBeenCalled();
        expect(strategy.renderCount).toBe(8);
        expect(strategy.contentSize).toBe(3000);
    });

    it('Should react to cross-axis resize when using Window as viewport (verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        const host = document.body.appendChild(document.createElement('div'));
        host.style.width = '200px';

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="verticalTtb">
                    {/* Item height is half of container cross-axis width */}
                    {(item) => <div style={{ width: '100%', 'aspect-ratio': '2 / 1' }}>{item}</div>}
                </VirtualFor>
            ),
            host
        );

        await Awaiter.afterAnimationFrame();

        // At 200px width, each item is 100px tall -> 9 items fit in 720px + 100px = 820px -> contentSize = 2000px
        expect(strategy.renderCount).toBe(9);
        expect(strategy.contentSize).toBe(2000);

        // Expand host width to 400px -> items become 200px tall (+100px each for 9 rendered items = +900px)
        host.style.width = '400px';
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.contentSize).toBe(2900);
    });

    it('Should react to cross-axis resize when using Window as viewport (horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 30 }, (_, i) => i);
        const host = document.body.appendChild(document.createElement('div'));
        host.style.height = '200px';

        render(
            () => (
                <VirtualFor
                    each={items}
                    strategy={strategy}
                    orientation="horizontalLtr"
                    containerSetup={(container, expander) => {
                        container.style.display = 'flex';
                        container.style.flexDirection = 'row';
                        container.style.height = '100%';
                        expander.style.flexShrink = '0';
                    }}
                >
                    {/* Item width is half of container cross-axis height */}
                    {(item) => <div style={{ height: '100%', 'aspect-ratio': '1 / 2' }}>{item}</div>}
                </VirtualFor>
            ),
            host
        );

        await Awaiter.afterAnimationFrame();

        // At 200px height, each item is 100px wide -> 14 items fit in 1280px + 100px = 1380px -> contentSize = 3000px
        expect(strategy.renderCount).toBe(14);
        expect(strategy.contentSize).toBe(3000);

        // Expand host height to 400px -> items become 200px wide (+100px each for 14 rendered items = +1400px)
        host.style.height = '400px';
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.contentSize).toBe(4400);
    });

    it('Should react to cross-axis resize when using Window as viewport (horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 30 }, (_, i) => i);
        const host = document.body.appendChild(document.createElement('div'));
        host.style.height = '200px';
        document.documentElement.dir = 'rtl';

        render(
            () => (
                <VirtualFor
                    each={items}
                    strategy={strategy}
                    orientation="horizontalRtl"
                    containerSetup={(container, expander) => {
                        container.style.display = 'flex';
                        container.style.flexDirection = 'row';
                        container.style.flexShrink = '0';
                        container.style.overflowX = 'hidden';
                        container.style.height = '100%';
                        expander.style.flexShrink = '0';
                    }}
                >
                    {/* Item width is half of container cross-axis height */}
                    {(item) => <div style={{ height: '100%', 'aspect-ratio': '1 / 2' }}>{item}</div>}
                </VirtualFor>
            ),
            host
        );

        await Awaiter.afterAnimationFrame();
        scrollWindowTo('horizontalRtl', 0);
        await Awaiter.afterAnimationFrame();

        // At 200px height, each item is 100px wide -> 14 items fit in 1280px + 100px = 1380px -> contentSize = 3000px
        expect(strategy.renderCount).toBe(14);
        expect(strategy.contentSize).toBe(3000);

        // Expand host height to 400px -> items become 200px wide (+100px each for 14 rendered items = +1400px)
        host.style.height = '400px';
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.contentSize).toBe(4400);
    });

    it('Should recalculate contentSize and renderCount when the browser window resizes in the cross axis (Window viewport).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 320, bufferPx: 100, recordLength: 1 });
        // 10 items * estimated 320px = 3200px initial contentSize
        const items = Array.from({ length: 10 }, (_, i) => i);
        const host = document.body.appendChild(document.createElement('div'));
        host.style.width = '100%';

        try {
            // Ensure initial window viewport is 1280x720 (cross-axis width = 1280px)
            await page.viewport(1280, 720);

            render(
                () => (
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb">
                        {/* With aspect-ratio: 4 / 1, at 1280px width item height is 320px; at 640px width item height is 160px */}
                        {(item) => <div style={{ width: '100%', 'aspect-ratio': '4 / 1' }}>{item}</div>}
                    </VirtualFor>
                ),
                host
            );

            await Awaiter.afterAnimationFrame();

            // At 1280x720: viewport (720) + buffer (100) = 820px -> 3 items (3 * 320px = 960px), contentSize = 3200px
            expect(strategy.renderCount).toBe(3);
            expect(strategy.contentSize).toBe(3200);

            // Shrink window width (cross-axis) from 1280px to 640px -> items shrink from 320px to 160px tall
            await page.viewport(640, 720);
            await Awaiter.afterAnimationFrame();
            await Awaiter.afterAnimationFrame();
            await Awaiter.afterAnimationFrame();

            // At 640x720: 820px / 160px -> 6 items fit in viewport+buffer (6 * 160px = 960px) + 4 unmeasured items * 320px (1280px) = 2240px
            expect(strategy.renderCount).toBe(6);
            expect(strategy.contentSize).toBe(2240);
        } finally {
            await page.viewport(1280, 720);
        }
    });

    it('Should recalculate contentSize and renderCount when the browser window resizes in the cross axis (Window viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 360, bufferPx: 100, recordLength: 1 });
        // 10 items * estimated 360px = 3600px initial contentSize
        const items = Array.from({ length: 10 }, (_, i) => i);
        const host = document.body.appendChild(document.createElement('div'));
        host.style.height = '100vh';

        try {
            // Ensure initial window viewport is 1280x720 (cross-axis height = 720px)
            await page.viewport(1280, 720);

            render(
                () => (
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="horizontalLtr"
                        containerSetup={(container, expander) => {
                            container.style.display = 'flex';
                            container.style.flexDirection = 'row';
                            container.style.height = '100%';
                            expander.style.flexShrink = '0';
                        }}
                    >
                        {/* With aspect-ratio: 1 / 2, at 720px height item width is 360px; at 360px height item width is 180px */}
                        {(item) => <div style={{ height: '100%', 'aspect-ratio': '1 / 2' }}>{item}</div>}
                    </VirtualFor>
                ),
                host
            );

            await Awaiter.afterAnimationFrame();

            // At 1280x720: viewport (1280) + buffer (100) = 1380px -> 4 items (4 * 360px = 1440px), contentSize = 3600px
            expect(strategy.renderCount).toBe(4);
            expect(strategy.contentSize).toBe(3600);

            // Shrink window height (cross-axis) from 720px to 360px -> items shrink from 360px to 180px wide
            await page.viewport(1280, 360);
            await Awaiter.afterAnimationFrame();
            await Awaiter.afterAnimationFrame();
            await Awaiter.afterAnimationFrame();

            // At 1280x360: 1380px / 180px -> 8 items fit in viewport+buffer (8 * 180px = 1440px) + 2 unmeasured items * 360px (720px) = 2160px
            expect(strategy.renderCount).toBe(8);
            expect(strategy.contentSize).toBe(2160);
        } finally {
            await page.viewport(1280, 720);
        }
    });

    it('Should recalculate contentSize and renderCount when the browser window resizes in the cross axis (Window viewport, horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 360, bufferPx: 100, recordLength: 1 });
        // 10 items * estimated 360px = 3600px initial contentSize
        const items = Array.from({ length: 10 }, (_, i) => i);
        const host = document.body.appendChild(document.createElement('div'));
        host.style.height = '100vh';
        document.documentElement.dir = 'rtl';

        try {
            // Ensure initial window viewport is 1280x720 (cross-axis height = 720px)
            await page.viewport(1280, 720);

            render(
                () => (
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="horizontalRtl"
                        containerSetup={(container, expander) => {
                            container.style.display = 'flex';
                            container.style.flexDirection = 'row';
                            container.style.flexShrink = '0';
                            container.style.overflowX = 'hidden';
                            container.style.height = '100%';
                            expander.style.flexShrink = '0';
                        }}
                    >
                        {/* With aspect-ratio: 1 / 2, at 720px height item width is 360px; at 360px height item width is 180px */}
                        {(item) => <div style={{ height: '100%', 'aspect-ratio': '1 / 2' }}>{item}</div>}
                    </VirtualFor>
                ),
                host
            );

            await Awaiter.afterAnimationFrame();
            scrollWindowTo('horizontalRtl', 0);
            await Awaiter.afterAnimationFrame();

            // At 1280x720: viewport (1280) + buffer (100) = 1380px -> 4 items (4 * 360px = 1440px), contentSize = 3600px
            expect(strategy.renderCount).toBe(4);
            expect(strategy.contentSize).toBe(3600);

            // Shrink window height (cross-axis) from 720px to 360px -> items shrink from 360px to 180px wide
            await page.viewport(1280, 360);
            await Awaiter.afterAnimationFrame();
            await Awaiter.afterAnimationFrame();
            await Awaiter.afterAnimationFrame();

            // At 1280x360: 1380px / 180px -> 8 items fit in viewport+buffer (8 * 180px = 1440px) + 2 unmeasured items * 360px (720px) = 2160px
            expect(strategy.renderCount).toBe(8);
            expect(strategy.contentSize).toBe(2160);
        } finally {
            await page.viewport(1280, 720);
        }
    });

    it('Should recalculate contentSize and renderCount when an element viewport resizes in the cross axis (verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        // 10 items * estimated 100px = 1000px initial contentSize
        const items = Array.from({ length: 10 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '400px', height: '300px', overflow: 'auto' }}
                >
                    {/* With aspect-ratio: 4 / 1, at 400px width item height is 100px; at 200px width item height is 50px */}
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb">
                        {(item) => <div style={{ width: '100%', 'aspect-ratio': '4 / 1' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();

        // At 400x300: viewport (300) + buffer (100) = 400px -> 4 items (4 * 100px = 400px), contentSize = 1000px
        expect(strategy.renderCount).toBe(4);
        expect(strategy.contentSize).toBe(1000);

        // Shrink viewport width (cross-axis) from 400px to 200px -> items shrink from 100px to 50px tall
        viewportEl.style.width = '200px';
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // At 200x300: 400px / 50px -> 8 items fit in viewport+buffer (8 * 50px = 400px) + 2 unmeasured items * 100px (200px) = 600px
        expect(strategy.renderCount).toBe(8);
        expect(strategy.contentSize).toBe(600);
    });

    it('Should recalculate contentSize and renderCount when an element viewport resizes in the cross axis (verticalBtt).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        // 10 items * estimated 100px = 1000px initial contentSize
        const items = Array.from({ length: 10 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '400px', height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'column-reverse' }}
                >
                    {/* With aspect-ratio: 4 / 1, at 400px width item height is 100px; at 200px width item height is 50px */}
                    <VirtualFor each={items} strategy={strategy} orientation="verticalBtt">
                        {(item) => <div style={{ width: '100%', 'aspect-ratio': '4 / 1' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'verticalBtt', 0);
        await Awaiter.afterAnimationFrame();

        // At 400x300: viewport (300) + buffer (100) = 400px -> 4 items (4 * 100px = 400px), contentSize = 1000px
        expect(strategy.renderCount).toBe(4);
        expect(strategy.contentSize).toBe(1000);

        // Shrink viewport width (cross-axis) from 400px to 200px -> items shrink from 100px to 50px tall
        viewportEl.style.width = '200px';
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // At 200x300: 400px / 50px -> 8 items fit in viewport+buffer (8 * 50px = 400px) + 2 unmeasured items * 100px (200px) = 600px
        expect(strategy.renderCount).toBe(8);
        expect(strategy.contentSize).toBe(600);
    });

    it('Should recalculate contentSize and renderCount when an element viewport resizes in the cross axis (horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        // 10 items * estimated 100px = 1000px initial contentSize
        const items = Array.from({ length: 10 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '400px', overflow: 'auto', display: 'flex' }}
                >
                    {/* With aspect-ratio: 1 / 4, at 400px height item width is 100px; at 200px height item width is 50px */}
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr">
                        {(item) => <div style={{ height: '100%', 'aspect-ratio': '1 / 4' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // At 300x400: viewport (300) + buffer (100) = 400px -> 4 items (4 * 100px = 400px), contentSize = 1000px
        expect(strategy.renderCount).toBe(4);
        expect(strategy.contentSize).toBe(1000);

        // Shrink viewport height (cross-axis) from 400px to 200px -> items shrink from 100px to 50px wide
        viewportEl.style.height = '200px';
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // At 300x200: 400px / 50px -> 8 items fit in viewport+buffer (8 * 50px = 400px) + 2 unmeasured items * 100px (200px) = 600px
        expect(strategy.renderCount).toBe(8);
        expect(strategy.contentSize).toBe(600);
    });

    it('Should recalculate contentSize and renderCount when an element viewport resizes in the cross axis (horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 100, bufferPx: 100, recordLength: 1 });
        // 10 items * estimated 100px = 1000px initial contentSize
        const items = Array.from({ length: 10 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '400px', overflow: 'auto', display: 'flex', 'flex-direction': 'row-reverse' }}
                >
                    {/* With aspect-ratio: 1 / 4, at 400px height item width is 100px; at 200px height item width is 50px */}
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalRtl">
                        {(item) => <div style={{ height: '100%', 'aspect-ratio': '1 / 4' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'horizontalRtl', 0);
        await Awaiter.afterAnimationFrame();

        // At 300x400: viewport (300) + buffer (100) = 400px -> 4 items (4 * 100px = 400px), contentSize = 1000px
        expect(strategy.renderCount).toBe(4);
        expect(strategy.contentSize).toBe(1000);

        // Shrink viewport height (cross-axis) from 400px to 200px -> items shrink from 100px to 50px wide
        viewportEl.style.height = '200px';
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // At 300x200: 400px / 50px -> 8 items fit in viewport+buffer (8 * 50px = 400px) + 2 unmeasured items * 100px (200px) = 600px
        expect(strategy.renderCount).toBe(8);
        expect(strategy.contentSize).toBe(600);
    });

    it('Should measure records including vertical child margins and update range on scroll (Element viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto' }}
                >
                    {/* Each child is 40px tall + 5px top & 5px bottom margin = 50px per record in flex layout */}
                    <TestVirtualFor each={items} strategy={strategy} orientation="verticalTtb" childMargin="5px 0px">
                        {(item) => <div style={{ height: '40px' }}>{item}</div>}
                    </TestVirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 300px viewport + 100px buffer = 400px -> 8 records (50px each), total contentSize = 20 * 50px = 1000px
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(9);
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(995);

        // Scroll to 500px -> offsetStart = 400px -> record 8 (renderOffset = 400px)
        scrollElementTo(viewportEl, 'verticalTtb', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(395);
        expect(strategy.contentSize).toBe(990);
    });

    it('Should measure records including horizontal child margins and update range on scroll (Element viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '100px', overflow: 'auto' }}
                >
                    {/* 40px width + 5px left & 5px right margin = 50px per record */}
                    <TestVirtualFor each={items} strategy={strategy} orientation="horizontalLtr" childMargin="0px 5px">
                        {(item) => <div style={{ width: '40px', height: '100%' }}>{item}</div>}
                    </TestVirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(9);
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(995);

        scrollElementTo(viewportEl, 'horizontalLtr', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(395);
        expect(strategy.contentSize).toBe(990);
    });

    it('Should measure records including horizontal child margins and update range on scroll (Element viewport, horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '100px', overflow: 'auto', display: 'flex', 'flex-direction': 'row-reverse' }}
                >
                    {/* 40px width + 5px left & 5px right margin = 50px per record */}
                    <TestVirtualFor each={items} strategy={strategy} orientation="horizontalRtl" childMargin="0px 5px">
                        {(item) => <div style={{ width: '40px', height: '100%' }}>{item}</div>}
                    </TestVirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'horizontalRtl', 0);
        await Awaiter.afterAnimationFrame();

        // In row-reverse, record 0 has 5px right margin + 40px box = 45px, records 1..8 have 50px -> 9 records rendered, contentSize = 995px
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(9);
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(995);

        scrollElementTo(viewportEl, 'horizontalRtl', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(395);
        expect(strategy.contentSize).toBe(990);
    });

    it('Should measure records including vertical child margins and update range on scroll (Element viewport, verticalBtt).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'column-reverse' }}
                >
                    <TestVirtualFor each={items} strategy={strategy} orientation="verticalBtt" childMargin="5px 0px">
                        {(item) => <div style={{ height: '40px' }}>{item}</div>}
                    </TestVirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'verticalBtt', 0);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(9); //5px margin bottom
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(995);

        scrollElementTo(viewportEl, 'verticalBtt', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(395);
        expect(strategy.contentSize).toBe(990);
    });

    it('Should account for containerPadding on the start edge when measuring items (element viewport).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 10 }, (_, i) => i);

        render(
            () => (
                <VirtualScrollViewport style={{ height: '300px', overflow: 'auto' }}>
                    {/* Top padding 30px adds +30px to the first record's measured extent (50px + 30px = 80px) */}
                    <TestVirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="verticalTtb"
                        childMargin="0px"
                        containerPadding="30px 0px 0px 0px"
                    >
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </TestVirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Record 0 = 50px + 30px top padding = 80px; records 1..9 = 9 * 50px = 450px -> total 530px
        expect(strategy.contentSize).toBe(530);
    });

    it('Should measure records including vertical child margins and update range on scroll (Window viewport, verticalTtb).', async () => {
        // Window viewport height is 720px (set in beforeAll)
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);

        render(
            () => (
                <TestVirtualFor each={items} strategy={strategy} orientation="verticalTtb" childMargin="5px 0px">
                    {(item) => <div style={{ height: '40px' }}>{item}</div>}
                </TestVirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Record 0 = 45px, records 1..15 = 15 * 50px = 750px -> 795px < 820px (720 + 100) -> 17 records rendered (0..16), contentSize = 1995px
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(17);
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(1995);

        // Scroll window down by 1000px -> offsetStart = 900px -> record 18 (45 + 17 * 50 = 895px < 900px < 945px)
        scrollWindowTo('verticalTtb', 1000);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(18);
        expect(strategy.renderOffset).toBe(895);
        expect(strategy.contentSize).toBe(1990);
    });

    it('Should measure records including horizontal child margins and update range on scroll (Window viewport, horizontalLtr).', async () => {
        // Window viewport width is 1280px (set in beforeAll)
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 60 }, (_, i) => i);

        render(
            () => (
                <TestVirtualFor each={items} strategy={strategy} orientation="horizontalLtr" childMargin="0px 5px">
                    {(item) => <div style={{ width: '40px', height: '100px' }}>{item}</div>}
                </TestVirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Record 0 = 45px, records 1..26 = 26 * 50px = 1300px -> 1345px < 1380px (1280 + 100) -> 28 records rendered (0..27), contentSize = 1995px
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(28);
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(2995);

        // Scroll window right by 1000px -> offsetStart = 900px -> record 18 (45 + 17 * 50 = 895px < 900px < 945px)
        scrollWindowTo('horizontalLtr', 1000);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(18);
        expect(strategy.renderOffset).toBe(895);
        expect(strategy.contentSize).toBe(2990);
    });

    it('Should measure records including horizontal child margins and update range on scroll (Window viewport, horizontalRtl).', async () => {
        // Window viewport width is 1280px (set in beforeAll)
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 60 }, (_, i) => i);
        document.documentElement.dir = 'rtl';

        render(
            () => (
                <TestVirtualFor
                    containerSetup={(container, expander) => {
                        container.style.display = 'flex';
                        container.style.flexDirection = 'row';
                        container.style.flexShrink = '0';
                        container.style.overflowX = 'hidden';
                        expander.style.flexShrink = '0';
                    }}
                    each={items}
                    strategy={strategy}
                    orientation="horizontalRtl"
                    childMargin="0px 5px"
                >
                    {(item) => <div style={{ width: '40px', height: '100px' }}>{item}</div>}
                </TestVirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollWindowTo('horizontalRtl', 0);
        await Awaiter.afterAnimationFrame();

        // Record 0 = 45px, records 1..26 = 26 * 50px = 1300px -> 1345px < 1380px (1280 + 100) -> 28 records rendered (0..27), contentSize = 1995px
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderCount).toBe(28);
        expect(strategy.renderOffset).toBe(0);
        expect(strategy.contentSize).toBe(2995);

        // Scroll window left by 1000px -> offsetStart = 900px -> record 18 (45 + 17 * 50 = 895px < 900px < 945px)
        scrollWindowTo('horizontalRtl', 1000);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(18);
        expect(strategy.renderOffset).toBe(895);
        expect(strategy.contentSize).toBe(2990);
    });

    it('Should account for containerPadding on the start edge when measuring items (Window viewport).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 10 }, (_, i) => i);

        render(
            () => (
                <TestVirtualFor
                    each={items}
                    strategy={strategy}
                    orientation="verticalTtb"
                    childMargin="0px"
                    containerPadding="30px 0px 0px 0px"
                >
                    {(item) => <div style={{ height: '50px' }}>{item}</div>}
                </TestVirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Record 0 = 50px + 30px top padding = 80px; records 1..9 = 9 * 50px = 450px -> total 530px
        expect(strategy.contentSize).toBe(530);
    });

    it('Should anchor scroll position when scrolling backwards into taller unmeasured items with vertical margins (Element viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto' }}
                >
                    <TestVirtualFor each={items} strategy={strategy} orientation="verticalTtb" childMargin="5px 0px">
                        {(item) => (
                            <div style={{ height: item === 9 ? '80px' : '40px' }}>
                                {item}
                            </div>
                        )}
                    </TestVirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(0);
        expect(strategy.contentSize).toBe(995);

        // Jump forward to 700px so records 8..11 remain unmeasured
        scrollElementTo(viewportEl, 'verticalTtb', 700);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(12);
        expect(strategy.contentSize).toBe(990);

        // Scroll backwards to 500px -> record 9 (above scrollTop = 500px) renders at 90px (+40px),
        // record 8 renders at 45px (-5px) above scrollTop, and record 12 regains +5px below scrollTop
        scrollElementTo(viewportEl, 'verticalTtb', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(8);
        expect(strategy.contentSize).toBe(1030);
        // Scroll position anchored by anchorDelta (-5px + 40px = +35px) -> 500 + 35 = 535px
        expect(viewportEl.scrollTop).toBe(535);
    });

    it('Should anchor scroll position when scrolling backwards into wider unmeasured items with horizontal margins (Element viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '100px', overflow: 'auto' }}
                >
                    <TestVirtualFor each={items} strategy={strategy} orientation="horizontalLtr" childMargin="0px 5px">
                        {(item) => (
                            <div style={{ width: item === 9 ? '80px' : '40px', height: '100%' }}>
                                {item}
                            </div>
                        )}
                    </TestVirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(0);
        expect(strategy.contentSize).toBe(995);

        // Jump forward to 700px so records 8..11 remain unmeasured
        scrollElementTo(viewportEl, 'horizontalLtr', 700);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(12);
        expect(strategy.contentSize).toBe(990);

        // Scroll backwards to 500px -> record 9 (before scrollLeft = 500px) renders at 90px (+40px),
        // record 8 renders at 45px (-5px) before scrollLeft, and record 12 regains +5px after scrollLeft
        scrollElementTo(viewportEl, 'horizontalLtr', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(8);
        expect(strategy.contentSize).toBe(1030);
        // Scroll position anchored by anchorDelta (-5px + 40px = +35px) -> 500 + 35 = 535px
        expect(viewportEl.scrollLeft).toBe(535);
    });
    
    it('Should anchor scroll position when scrolling backwards into wider unmeasured items with horizontal margins (Element viewport, horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '100px', overflow: 'auto', display: 'flex', 'flex-direction': 'row-reverse' }}
                >
                    <TestVirtualFor each={items} strategy={strategy} orientation="horizontalRtl" childMargin="0px 5px">
                        {(item) => (
                            <div style={{ width: item === 9 ? '80px' : '40px', height: '100%' }}>
                                {item}
                            </div>
                        )}
                    </TestVirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'horizontalRtl', 0);
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(0);
        expect(strategy.contentSize).toBe(995);

        // Jump forward to 700px so records 8..11 remain unmeasured
        scrollElementTo(viewportEl, 'horizontalRtl', 700);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(12);
        expect(strategy.contentSize).toBe(990);

        // Scroll backwards to 500px -> record 9 (before scrollOffset = 500px) renders at 90px (+40px),
        // record 8 renders at 45px (-5px) before scrollOffset, and record 12 regains +5px after scrollOffset
        scrollElementTo(viewportEl, 'horizontalRtl', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(8);
        expect(strategy.contentSize).toBe(1030);
        // In flex-direction: row-reverse, scrollOffset = 535px corresponds to scrollLeft = -535px
        expect(viewportEl.scrollLeft).toBe(-535);
    });

    it('Should anchor scroll position when scrolling backwards into taller unmeasured items with vertical margins (Element viewport, verticalBtt).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'column-reverse' }}
                >
                    <TestVirtualFor each={items} strategy={strategy} orientation="verticalBtt" childMargin="5px 0px">
                        {(item) => (
                            <div style={{ height: item === 9 ? '80px' : '40px' }}>
                                {item}
                            </div>
                        )}
                    </TestVirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        scrollElementTo(viewportEl, 'verticalBtt', 0);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(0);
        expect(strategy.contentSize).toBe(995);

        // Jump forward to 700px so records 8..11 remain unmeasured
        scrollElementTo(viewportEl, 'verticalBtt', 700);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(12);
        expect(strategy.contentSize).toBe(990);

        // Scroll backwards to 500px -> record 9 (before scrollOffset = 500px) renders at 90px (+40px),
        // record 8 renders at 45px (-5px) before scrollOffset, and record 12 regains +5px after scrollOffset
        scrollElementTo(viewportEl, 'verticalBtt', 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(8);
        expect(strategy.contentSize).toBe(1030);
        // In flex-direction: column-reverse, scrollOffset = 535px corresponds to scrollTop = -535px
        expect(viewportEl.scrollTop).toBe(-535);
    });

    it('Should anchor scroll position when scrolling backwards into taller unmeasured items with vertical margins (Window viewport, verticalTtb).', async () => {
        // Window viewport height is 720px (set in beforeAll)
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);

        render(
            () => (
                <TestVirtualFor each={items} strategy={strategy} orientation="verticalTtb" childMargin="5px 0px">
                    {(item) => (
                        <div style={{ height: item === 19 ? '80px' : '40px' }}>
                            {item}
                        </div>
                    )}
                </TestVirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(0);
        expect(strategy.contentSize).toBe(1995);

        // Jump forward to 1200px so records 18..21 remain unmeasured
        scrollWindowTo('verticalTtb', 1200);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(22);
        expect(strategy.contentSize).toBe(1990);

        // Scroll backwards to 1000px -> record 19 (above scrollY = 1000px) renders at 90px (+40px),
        // record 18 renders at 45px (-5px) above scrollY, and record 22 regains +5px below scrollY
        scrollWindowTo('verticalTtb', 1000);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(18);
        expect(strategy.contentSize).toBe(2030);
        // Window scrollY anchored by anchorDelta (-5px + 40px = +35px) -> 1000 + 35 = 1035px
        expect(window.scrollY).toBe(1035);
    });

    it('Should anchor scroll position when scrolling backwards into wider unmeasured items with horizontal margins (Window viewport, horizontalLtr).', async () => {
        // Window viewport width is 1280px (set in beforeAll)
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 60 }, (_, i) => i);

        render(
            () => (
                <TestVirtualFor each={items} strategy={strategy} orientation="horizontalLtr" childMargin="0px 5px">
                    {(item) => (
                        <div style={{ width: item === 28 ? '80px' : '40px', height: '100px' }}>
                            {item}
                        </div>
                    )}
                </TestVirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(0);
        expect(strategy.contentSize).toBe(2995);

        // Jump forward to 1600px so records 28..29 remain unmeasured
        scrollWindowTo('horizontalLtr', 1600);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(30);
        expect(strategy.contentSize).toBe(2990);

        // Scroll backwards to 1450px -> record 28 (before scrollX = 1450px) renders at 90px (+40px),
        // record 27 renders at 45px (-5px) before scrollX, and record 30 regains +5px after scrollX
        scrollWindowTo('horizontalLtr', 1450);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(27);
        expect(strategy.contentSize).toBe(3030);
        // Window scrollX anchored by anchorDelta (-5px + 40px = +35px) -> 1450 + 35 = 1485px
        expect(window.scrollX).toBe(1485);
    });

    it('Should anchor scroll position when scrolling backwards into wider unmeasured items with horizontal margins (Window viewport, horizontalRtl).', async () => {
        // Window viewport width is 1280px (set in beforeAll)
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 60 }, (_, i) => i);
        document.documentElement.dir = 'rtl';

        render(
            () => (
                <TestVirtualFor
                    containerSetup={(container, expander) => {
                        container.style.display = 'flex';
                        container.style.flexDirection = 'row';
                        container.style.flexShrink = '0';
                        container.style.overflowX = 'hidden';
                        expander.style.flexShrink = '0';
                    }}
                    each={items}
                    strategy={strategy}
                    orientation="horizontalRtl"
                    childMargin="0px 5px"
                >
                    {(item) => (
                        <div style={{ width: item === 28 ? '80px' : '40px', height: '100px' }}>
                            {item}
                        </div>
                    )}
                </TestVirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        scrollWindowTo('horizontalRtl', 0);
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(0);
        expect(strategy.contentSize).toBe(2995);

        // Jump forward to 1600px so records 28..29 remain unmeasured
        scrollWindowTo('horizontalRtl', 1600);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(30);
        expect(strategy.contentSize).toBe(2990);

        // Scroll backwards to 1450px -> record 28 (before scrollOffset = 1450px) renders at 90px (+40px),
        // record 27 renders at 45px (-5px) before scrollOffset, and record 30 regains +5px after scrollOffset
        scrollWindowTo('horizontalRtl', 1450);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.startIndex).toBe(27);
        expect(strategy.contentSize).toBe(3030);
        // In dir="rtl", scrollOffset = 1485px corresponds to window.scrollX = -1485px
        expect(window.scrollX).toBe(-1485);
    });

    it('Should measure records with end container padding, child margins, and includeEndOffset: true on scroll (Element viewport, verticalTtb, recordLength = 3).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({
            estimatedSize: 50,
            bufferPx: 100,
            recordLength: 3,
            includeEndOffset: true,
        });
        // 20 items -> 7 records * 50px = 350px initial contentSize
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '320px', height: '150px', 'overflow-y': 'scroll' }}
                >
                    <TestVirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="verticalTtb"
                        childMargin="5px 0px"
                        containerPadding="0px 0px 10px 0px"
                        containerSetup={(container, expander) => {
                            container.style.display = 'grid';
                            container.style.gridTemplateColumns = 'repeat(3, 100px)';
                            container.style.gridAutoRows = 'max-content';
                            container.style.alignItems = 'start';
                            container.style.justifyItems = 'start';
                            container.style.boxSizing = 'border-box';
                            container.style.overflowY = 'hidden';
                            expander.style.gridColumn = '1 / -1';
                        }}
                    >
                        {(item) => (
                            <div
                                style={{
                                    height: item === 1 ? '60px' : item === 18 ? '65px' : '40px',
                                }}
                            />
                        )}
                    </TestVirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Record 0: 5px marginTop + 60px = 65px (+15px) -> 350 + 15 = 365px
        expect(strategy.startIndex).toBe(0);
        expect(strategy.contentSize).toBe(365);

        // Scroll to the bottom so the last record (items 18 & 19) is rendered and measured
        scrollElementTo(viewportEl, 'verticalTtb', 300);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // First rendered row after expander loses 5px prev marginBottom (-5px),
        // Record 6: 5px prev marginBottom + 5px marginTop + 65px + 5px marginBottom + 10px paddingBottom = 90px (+40px) -> 365 - 5 + 40 = 400px
        expect(strategy.contentSize).toBe(400);
    });

    it('Should measure records with end container padding, child margins, and includeEndOffset: true on scroll (Element viewport, verticalBtt, recordLength = 3).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({
            estimatedSize: 50,
            bufferPx: 100,
            recordLength: 3,
            includeEndOffset: true,
        });
        // 20 items -> 7 records * 50px = 350px initial contentSize
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{
                        width: '320px',
                        height: '150px',
                        'overflow-y': 'scroll',
                        display: 'flex',
                        'flex-direction': 'column-reverse',
                    }}
                >
                    <TestVirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="verticalBtt"
                        childMargin="5px 0px"
                        containerPadding="10px 0px 0px 0px"
                        containerSetup={(container, expander) => {
                            container.style.display = 'flex';
                            container.style.flexDirection = 'row-reverse';
                            container.style.flexWrap = 'wrap-reverse';
                            container.style.alignItems = 'flex-end';
                            container.style.alignContent = 'flex-start';
                            container.style.width = '300px';
                            container.style.boxSizing = 'border-box';
                            container.style.flexShrink = '0';
                            container.style.overflowY = 'hidden';
                            expander.style.width = '100%';
                            expander.style.flexShrink = '0';
                        }}
                    >
                        {(item) => (
                            <div
                                style={{
                                    width: '100px',
                                    height: item === 1 ? '60px' : item === 18 ? '65px' : '40px',
                                }}
                            />
                        )}
                    </TestVirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Record 0 (bottom): 5px marginBottom + 60px = 65px (+15px) -> 350 + 15 = 365px
        expect(strategy.startIndex).toBe(0);
        expect(strategy.contentSize).toBe(365);

        // Scroll to the top end (offset 300px in verticalBtt) so the last record (items 18 & 19) is rendered and measured
        scrollElementTo(viewportEl, 'verticalBtt', 300);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // First rendered row after expander loses 5px prev marginTop (-5px),
        // Record 6 (top end): 5px prev marginTop + 5px marginBottom + 65px + 5px marginTop + 10px paddingTop = 90px (+40px) -> 365 - 5 + 40 = 400px
        expect(strategy.contentSize).toBe(400);
    });

    it('Should measure records with end container padding, child margins, and includeEndOffset: true on scroll (Element viewport, horizontalLtr, recordLength = 3).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({
            estimatedSize: 50,
            bufferPx: 100,
            recordLength: 3,
            includeEndOffset: true,
        });
        // 20 items -> 7 records * 50px = 350px initial contentSize
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{
                        width: '150px',
                        height: '320px',
                        'overflow-x': 'scroll',
                    }}
                >
                    <TestVirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="horizontalLtr"
                        childMargin="0px 5px"
                        containerPadding="0px 10px 0px 0px"
                        containerSetup={(container, expander) => {
                            container.style.display = 'grid';
                            container.style.gridAutoFlow = 'column';
                            container.style.gridTemplateRows = 'repeat(3, 100px)';
                            container.style.gridAutoColumns = 'max-content';
                            container.style.alignItems = 'start';
                            container.style.justifyItems = 'start';
                            container.style.boxSizing = 'border-box';
                            container.style.overflowX = 'hidden';
                            expander.style.gridRow = '1 / -1';
                        }}
                    >
                        {(item) => (
                            <div
                                style={{
                                    width: item === 1 ? '60px' : item === 18 ? '65px' : '40px',
                                }}
                            />
                        )}
                    </TestVirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Record 0 (left): 5px marginLeft + 60px = 65px (+15px) -> 350 + 15 = 365px
        expect(strategy.startIndex).toBe(0);
        expect(strategy.contentSize).toBe(365);

        // Scroll to the right end (offset 300px in horizontalLtr) so the last record (items 18 & 19) is measured
        scrollElementTo(viewportEl, 'horizontalLtr', 300);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // First column after expander loses 5px prev marginRight (-5px),
        // Record 6 (right end): 5px prev marginRight + 5px marginLeft + 65px + 5px marginRight + 10px paddingRight = 90px (+40px) -> 365 - 5 + 40 = 400px
        expect(strategy.contentSize).toBe(400);
    });

    it('Should measure records with end container padding, child margins, and includeEndOffset: true on scroll (Element viewport, horizontalRtl, recordLength = 3).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({
            estimatedSize: 50,
            bufferPx: 100,
            recordLength: 3,
            includeEndOffset: true,
        });
        // 20 items -> 7 records * 50px = 350px initial contentSize
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{
                        width: '150px',
                        height: '320px',
                        'overflow-x': 'scroll',
                        display: 'flex',
                        'flex-direction': 'row-reverse',
                    }}
                >
                    <TestVirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="horizontalRtl"
                        childMargin="0px 5px"
                        containerPadding="0px 0px 0px 10px"
                        containerSetup={(container, expander) => {
                            container.style.display = 'flex';
                            container.style.flexDirection = 'column-reverse';
                            container.style.flexWrap = 'wrap-reverse';
                            container.style.alignItems = 'flex-end';
                            container.style.alignContent = 'flex-start';
                            container.style.height = '300px';
                            container.style.boxSizing = 'border-box';
                            container.style.flexShrink = '0';
                            container.style.overflowX = 'hidden';
                            expander.style.height = '100%';
                            expander.style.flexShrink = '0';
                        }}
                    >
                        {(item) => (
                            <div
                                style={{
                                    height: '100px',
                                    width: item === 1 ? '60px' : item === 18 ? '65px' : '40px',
                                }}
                            />
                        )}
                    </TestVirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Record 0 (right): 5px marginRight + 60px = 65px (+15px) -> 350 + 15 = 365px
        expect(strategy.startIndex).toBe(0);
        expect(strategy.contentSize).toBe(365);

        // Scroll to the left end (offset 300px in horizontalRtl) so the last record (items 18 & 19) is measured
        scrollElementTo(viewportEl, 'horizontalRtl', 300);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // First column after expander loses 5px prev marginLeft (-5px),
        // Record 6 (left end): 5px prev marginLeft + 5px marginRight + 65px + 5px marginLeft + 10px paddingLeft = 90px (+40px) -> 365 - 5 + 40 = 400px
        expect(strategy.contentSize).toBe(400);
    });

    it('Should reactively update contentSize when includeEndOffset option changes dynamically.', async () => {
        const [includeEnd, setIncludeEnd] = createSignal(false);
        const items = Array.from({ length: 10 }, (_, i) => i);
        let strategy!: _EstimatedRecordSizeStrategy;

        render(
            () => {
                strategy = new _EstimatedRecordSizeStrategy({
                    estimatedSize: 50,
                    bufferPx: 100,
                    recordLength: 3,
                    get includeEndOffset() {
                        return includeEnd();
                    },
                });

                return (
                    <VirtualScrollViewport style={{ width: '320px', height: '300px', 'overflow-y': 'scroll' }}>
                        <TestVirtualFor
                            each={items}
                            strategy={strategy}
                            orientation="verticalTtb"
                            childMargin="5px 0px"
                            containerPadding="0px 0px 10px 0px"
                            containerSetup={(container, expander) => {
                                container.style.display = 'grid';
                                container.style.gridTemplateColumns = 'repeat(3, 100px)';
                                container.style.gridAutoRows = 'max-content';
                                container.style.alignItems = 'start';
                                container.style.justifyItems = 'start';
                                container.style.boxSizing = 'border-box';
                                container.style.overflowY = 'hidden';
                                expander.style.gridColumn = '1 / -1';
                            }}
                        >
                            {(item) => (
                                <div
                                    style={{
                                        height: item === 9 ? '65px' : '40px',
                                    }}
                                />
                            )}
                        </TestVirtualFor>
                    </VirtualScrollViewport>
                );
            },
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // includeEndOffset = false: Row 0 (45px) + Rows 1..2 (100px) + Row 3 (75px) = 220px
        expect(strategy.contentSize).toBe(220);

        // Toggle includeEndOffset -> true (+5px child marginBottom + 10px container paddingBottom = +15px)
        setIncludeEnd(true);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.contentSize).toBe(235);

        // Toggle includeEndOffset -> false (-15px)
        setIncludeEnd(false);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.contentSize).toBe(220);
    });

    it('Should measure records with end container padding, child margins, and includeEndOffset: true on scroll (Window viewport, verticalTtb, recordLength = 3).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({
            estimatedSize: 50,
            bufferPx: 100,
            recordLength: 3,
            includeEndOffset: true,
        });

        const recordCount = Math.ceil((window.innerHeight + 300) / 50);
        const dataLength = recordCount * 3 - 1;
        const baseSize = recordCount * 50;
        const penultimateIndex = dataLength - 2;
        const items = Array.from({ length: dataLength }, (_, i) => i);

        window.scrollTo(0, 0);

        render(
            () => (
                <TestVirtualFor
                    each={items}
                    strategy={strategy}
                    orientation="verticalTtb"
                    childMargin="5px 0px"
                    containerPadding="0px 0px 10px 0px"
                    containerSetup={(container, expander) => {
                        container.style.display = 'grid';
                        container.style.gridTemplateColumns = 'repeat(3, 100px)';
                        container.style.gridAutoRows = 'max-content';
                        container.style.alignItems = 'start';
                        container.style.justifyItems = 'start';
                        container.style.boxSizing = 'border-box';
                        container.style.overflowY = 'hidden';
                        expander.style.gridColumn = '1 / -1';
                    }}
                >
                    {(item) => (
                        <div
                            style={{
                                height: item === 1 ? '60px' : item === penultimateIndex ? '65px' : '40px',
                            }}
                        />
                    )}
                </TestVirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Record 0: 5px marginTop + 60px = 65px (+15px) -> baseSize + 15
        expect(strategy.startIndex).toBe(0);
        expect(strategy.contentSize).toBe(baseSize + 15);

        // Scroll Window to the bottom so the last record is rendered and measured
        window.scrollTo(0, baseSize + 500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // First rendered row after expander loses 5px prev marginBottom (-5px),
        // Last record: 5px prev marginBottom + 5px marginTop + 65px + 5px marginBottom + 10px paddingBottom = 90px (+40px) -> baseSize + 50
        expect(strategy.contentSize).toBe(baseSize + 50);
    });

    it('Should measure records with end container padding, child margins, and includeEndOffset: true on scroll (Window viewport, horizontalLtr, recordLength = 3).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({
            estimatedSize: 50,
            bufferPx: 100,
            recordLength: 3,
            includeEndOffset: true,
        });

        const recordCount = Math.ceil((window.innerWidth + 300) / 50);
        const dataLength = recordCount * 3 - 1;
        const baseSize = recordCount * 50;
        const penultimateIndex = dataLength - 2;
        const items = Array.from({ length: dataLength }, (_, i) => i);

        render(
            () => (
                <TestVirtualFor
                    each={items}
                    strategy={strategy}
                    orientation="horizontalLtr"
                    childMargin="0px 5px"
                    containerPadding="0px 10px 0px 0px"
                    containerSetup={(container, expander) => {
                        container.style.display = 'grid';
                        container.style.gridAutoFlow = 'column';
                        container.style.gridTemplateRows = 'repeat(3, 100px)';
                        container.style.gridAutoColumns = 'max-content';
                        container.style.alignItems = 'start';
                        container.style.justifyItems = 'start';
                        container.style.boxSizing = 'border-box';
                        container.style.overflowX = 'hidden';
                        expander.style.gridRow = '1 / -1';
                    }}
                >
                    {(item) => (
                        <div
                            style={{
                                width: item === 1 ? '60px' : item === penultimateIndex ? '65px' : '40px',
                            }}
                        />
                    )}
                </TestVirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Record 0 (left): 5px marginLeft + 60px = 65px (+15px) -> baseSize + 15
        expect(strategy.startIndex).toBe(0);
        expect(strategy.contentSize).toBe(baseSize + 15);

        // Scroll Window to the right end so the last record is rendered and measured
        window.scrollTo(baseSize + 500, 0);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // First column after expander loses 5px prev marginRight (-5px),
        // Last record (right end): 5px prev marginRight + 5px marginLeft + 65px + 5px marginRight + 10px paddingRight = 90px (+40px) -> baseSize + 50
        expect(strategy.contentSize).toBe(baseSize + 50);
    });

    it('Should measure records with end container padding, child margins, and includeEndOffset: true on scroll (Window viewport, horizontalRtl, recordLength = 3).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({
            estimatedSize: 50,
            bufferPx: 100,
            recordLength: 3,
            includeEndOffset: true,
        });

        const recordCount = Math.ceil((window.innerWidth + 300) / 50);
        const dataLength = recordCount * 3 - 1;
        const baseSize = recordCount * 50;
        const penultimateIndex = dataLength - 2;
        const items = Array.from({ length: dataLength }, (_, i) => i);

        const prevDir = document.documentElement.dir;
        document.documentElement.dir = 'rtl';

        render(
            () => (
                <TestVirtualFor
                    each={items}
                    strategy={strategy}
                    orientation="horizontalRtl"
                    childMargin="0px 5px"
                    containerPadding="0px 0px 0px 10px"
                    containerSetup={(container, expander) => {
                        container.style.display = 'grid';
                        container.style.gridAutoFlow = 'column';
                        container.style.gridTemplateRows = 'repeat(3, 100px)';
                        container.style.gridAutoColumns = 'max-content';
                        container.style.alignItems = 'start';
                        container.style.justifyItems = 'start';
                        container.style.boxSizing = 'border-box';
                        container.style.overflowX = 'hidden';
                        expander.style.gridRow = '1 / -1';
                    }}
                >
                    {(item) => (
                        <div
                            style={{
                                width: item === 1 ? '60px' : item === penultimateIndex ? '65px' : '40px',
                            }}
                        />
                    )}
                </TestVirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Record 0 (right): 5px marginRight + 60px = 65px (+15px) -> baseSize + 15
        expect(strategy.startIndex).toBe(0);
        expect(strategy.contentSize).toBe(baseSize + 15);

        // Scroll Window to the left end (negative scrollX in dir="rtl") so the last record is measured
        window.scrollTo(-(baseSize + 500), 0);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // First column after expander loses 5px prev marginLeft (-5px),
        // Last record (left end): 5px prev marginLeft + 5px marginRight + 65px + 5px marginLeft + 10px paddingLeft = 90px (+40px) -> baseSize + 50
        expect(strategy.contentSize).toBe(baseSize + 50);

        document.documentElement.dir = prevDir;
    });

    it('Should reactively update contentSize when includeEndOffset changes dynamically (verticalTtb, recordLength = 3).', async () => {
        const [includeEndOffset, setIncludeEndOffset] = createSignal(false);
        const items = Array.from({ length: 10 }, (_, i) => i);
        let strategy!: _EstimatedRecordSizeStrategy;

        render(
            () => {
                strategy = new _EstimatedRecordSizeStrategy({
                    estimatedSize: 50,
                    bufferPx: 100,
                    recordLength: 3,
                    get includeEndOffset() {
                        return includeEndOffset();
                    },
                });

                return (
                    <VirtualScrollViewport style={{ width: '320px', height: '300px', 'overflow-y': 'scroll' }}>
                        <TestVirtualFor
                            each={items}
                            strategy={strategy}
                            orientation="verticalTtb"
                            childMargin="5px 0px"
                            containerPadding="0px 0px 10px 0px"
                            containerSetup={(container, expander) => {
                                container.style.display = 'grid';
                                container.style.gridTemplateColumns = 'repeat(3, 100px)';
                                container.style.gridAutoRows = 'max-content';
                                container.style.alignItems = 'start';
                                container.style.justifyItems = 'start';
                                container.style.boxSizing = 'border-box';
                                container.style.overflowY = 'hidden';
                                expander.style.gridColumn = '1 / -1';
                            }}
                        >
                            {(item) => (
                                <div
                                    style={{
                                        height: item === 1 ? '60px' : item === 9 ? '65px' : '40px',
                                    }}
                                />
                            )}
                        </TestVirtualFor>
                    </VirtualScrollViewport>
                );
            },
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // includeEndOffset = false:
        // Row 0: 5px + 60px = 65px
        // Rows 1..2: 2 * (5px + 5px + 40px) = 100px
        // Row 3 (item 9): 5px + 5px + 65px = 75px -> total = 240px
        expect(strategy.contentSize).toBe(240);

        // Toggle includeEndOffset -> true (+5px child marginBottom + 10px container paddingBottom = +15px -> 255px)
        setIncludeEndOffset(true);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.contentSize).toBe(255);

        // Toggle includeEndOffset -> false (-15px -> 240px)
        setIncludeEndOffset(false);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(strategy.contentSize).toBe(240);
    });

    it('Should validate arguments passed to scrollToOffset() and throw descriptive errors in dev mode.', () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });

        expect(() => strategy.scrollToOffset('100' as any)).toThrow(
            'VirtualScrollViewportController.scrollToOffset(): Invalid first argument! Expected a number.'
        );
        expect(() => strategy.scrollToOffset(Number.NaN)).toThrow(
            'VirtualScrollViewportController.scrollToOffset(): Invalid first argument! NaN is not supported.'
        );
        expect(() => strategy.scrollToOffset(Number.POSITIVE_INFINITY)).toThrow(
            'VirtualScrollViewportController.scrollToOffset(): Invalid first argument! Infinite numbers are not supported.'
        );
        expect(() => strategy.scrollToOffset(Number.NEGATIVE_INFINITY)).toThrow(
            'VirtualScrollViewportController.scrollToOffset(): Invalid first argument! Infinite numbers are not supported.'
        );
        expect(() => strategy.scrollToOffset(100, 'invalid' as any)).toThrow(
            'VirtualScrollViewportController.scrollToOffset(): Invalid second argument! Expected one of the following values: \'auto\', \'instant\', \'smooth\' or nothing.'
        );
    });

    it('Should validate arguments passed to scrollByOffset() and throw descriptive errors in dev mode.', () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });

        expect(() => strategy.scrollByOffset('100' as any)).toThrow(
            'VirtualScrollViewportController.scrollByOffset(): Invalid first argument! Expected a number.'
        );
        expect(() => strategy.scrollByOffset(Number.NaN)).toThrow(
            'VirtualScrollViewportController.scrollByOffset(): Invalid first argument! NaN is not supported.'
        );
        expect(() => strategy.scrollByOffset(Number.POSITIVE_INFINITY)).toThrow(
            'VirtualScrollViewportController.scrollByOffset(): Invalid first argument! Infinite numbers are not supported.'
        );
        expect(() => strategy.scrollByOffset(Number.NEGATIVE_INFINITY)).toThrow(
            'VirtualScrollViewportController.scrollByOffset(): Invalid first argument! Infinite numbers are not supported.'
        );
        expect(() => strategy.scrollByOffset(100, 'invalid' as any)).toThrow(
            'VirtualScrollViewportController.scrollByOffset(): Invalid second argument! Expected one of the following values: \'auto\', \'instant\', \'smooth\' or nothing.'
        );
    });

    it('Should validate arguments passed to scrollToIndex() and throw descriptive errors in dev mode.', () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });

        expect(() => strategy.scrollToIndex('5' as any)).toThrow(
            'VirtualScrollViewportController.scrollToIndex(): Invalid first argument! Expected a number.'
        );
        expect(() => strategy.scrollToIndex(Number.NaN)).toThrow(
            'VirtualScrollViewportController.scrollToIndex(): Invalid first argument! NaN is not supported.'
        );
        expect(() => strategy.scrollToIndex(Number.POSITIVE_INFINITY)).toThrow(
            'VirtualScrollViewportController.scrollToIndex(): Invalid first argument! Infinite numbers are not supported.'
        );
        expect(() => strategy.scrollToIndex(0, [] as any)).toThrow(
            'VirtualScrollViewportController.scrollToIndex(): Invalid second argument! Expected a non-array object or nothing.'
        );
        expect(() => strategy.scrollToIndex(0, { align: 'top' as any })).toThrow(
            'VirtualScrollViewportController.scrollToIndex({ align }): Invalid argument! Expected one of the following values: \'start\', \'center\', \'end\', \'auto\' or nothing.'
        );
        expect(() => strategy.scrollToIndex(0, { behavior: 'fast' as any })).toThrow(
            'VirtualScrollViewportController.scrollToIndex({ behavior }): Invalid argument! Expected one of the following values: \'auto\', \'instant\', \'smooth\' or nothing.'
        );
        expect(() => strategy.scrollToIndex(0, { offset: '10' as any })).toThrow(
            'VirtualScrollViewportController.scrollToIndex({ offset }): Invalid argument! Expected a number or nothing.'
        );
        expect(() => strategy.scrollToIndex(0, { offset: Number.NaN })).toThrow(
            'VirtualScrollViewportController.scrollToIndex({ offset }): Invalid argument! NaN is not supported.'
        );
        expect(() => strategy.scrollToIndex(0, { offset: Number.POSITIVE_INFINITY })).toThrow(
            'VirtualScrollViewportController.scrollToIndex({ offset }): Invalid argument! Infinite numbers are not supported.'
        );
    });

    it('Should validate arguments passed to scrollToStart() and throw descriptive errors in dev mode.', () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });

        expect(() => strategy.scrollToStart('invalid' as any)).toThrow(
            'VirtualScrollViewportController.scrollToStart(): Invalid argument! Expected one of the following values: \'auto\', \'instant\', \'smooth\' or nothing.'
        );
    });

    it('Should validate arguments passed to scrollToEnd() and throw descriptive errors in dev mode.', () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });

        expect(() => strategy.scrollToEnd('invalid' as any)).toThrow(
            'VirtualScrollViewportController.scrollToEnd(): Invalid argument! Expected one of the following values: \'auto\', \'instant\', \'smooth\' or nothing.'
        );
    });

    it('Should validate arguments passed to getItemOffset() and throw descriptive errors in dev mode.', () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });

        expect(() => strategy.getItemOffset('0' as any)).toThrow(
            'VirtualScrollViewportController.getItemOffset(): Invalid argument! Expected a number.'
        );
        expect(() => strategy.getItemOffset(Number.NaN)).toThrow(
            'VirtualScrollViewportController.getItemOffset(): Invalid argument! NaN is not supported.'
        );
        expect(() => strategy.getItemOffset(Number.POSITIVE_INFINITY)).toThrow(
            'VirtualScrollViewportController.getItemOffset(): Invalid argument! Infinite numbers are not supported.'
        );
    });

    it('Should validate arguments passed to isIndexReachable() and throw descriptive errors in dev mode.', () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });

        expect(() => strategy.isIndexReachable('0' as any)).toThrow(
            'VirtualScrollViewportController.isIndexReachable(): Invalid argument! Expected a number.'
        );
        expect(() => strategy.isIndexReachable(Number.NaN)).toThrow(
            'VirtualScrollViewportController.isIndexReachable(): Invalid argument! NaN is not supported.'
        );
        expect(() => strategy.isIndexReachable(Number.POSITIVE_INFINITY)).toThrow(
            'VirtualScrollViewportController.isIndexReachable(): Invalid argument! Infinite numbers are not supported.'
        );
    });
    ////////////////////////////////
    it('Should scroll to the target offset (Element viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport ref={viewportEl} style={{ height: '300px', overflow: 'auto' }}>
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb">
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        strategy.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(500);
        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(400);
    });
/////////////
    it('Should scroll to the target offset (Element viewport, verticalBtt).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'column-reverse' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="verticalBtt">
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        strategy.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(-500);
        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(400);
    });
/////////////
    it('Should scroll to the target offset (Element viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport ref={viewportEl} style={{ width: '300px', height: '100px', overflow: 'auto' }}>
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr">
                        {(item) => <div style={{ width: '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        strategy.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollLeft).toBe(500);
        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(400);
    });
//////////////////
    it('Should scroll to the target offset (Element viewport, horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '100px', overflow: 'auto', display: 'flex', 'flex-direction': 'row-reverse' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalRtl">
                        {(item) => <div style={{ width: '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        strategy.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollLeft).toBe(-500);
        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(400);
    });
///////////////
    it('Should scroll by relative offset twice (Element viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport ref={viewportEl} style={{ height: '300px', overflow: 'auto' }}>
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb" ref={controller}>
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollByOffset(300);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(300);
        expect(strategy.startIndex).toBe(4);
        expect(strategy.renderOffset).toBe(200);

        controller.scrollByOffset(200);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(500);
        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(400);
    });
/////////////////
    it('Should scroll by relative offset twice (Element viewport, verticalBtt).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'column-reverse' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="verticalBtt" ref={controller}>
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollByOffset(300);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(-300);
        expect(strategy.startIndex).toBe(4);
        expect(strategy.renderOffset).toBe(200);

        controller.scrollByOffset(200);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(-500);
        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(400);
    });
/////////////////
    it('Should scroll by relative offset twice (Element viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport ref={viewportEl} style={{ width: '300px', height: '100px', overflow: 'auto' }}>
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr" ref={controller}>
                        {(item) => <div style={{ width: '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollByOffset(300);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollLeft).toBe(300);
        expect(strategy.startIndex).toBe(4);
        expect(strategy.renderOffset).toBe(200);

        controller.scrollByOffset(200);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollLeft).toBe(500);
        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(400);
    });
/////////////////
    it('Should scroll by relative offset twice (Element viewport, horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '100px', overflow: 'auto', display: 'flex', 'flex-direction': 'row-reverse' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalRtl" ref={controller}>
                        {(item) => <div style={{ width: '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollByOffset(300);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollLeft).toBe(-300);
        expect(strategy.startIndex).toBe(4);
        expect(strategy.renderOffset).toBe(200);

        controller.scrollByOffset(200);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollLeft).toBe(-500);
        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(400);
    });

    it('Should log console.error and not scroll when scrollToIndex() is called with out-of-bounds or unreachable index.', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 3 });
        const items = Array.from({ length: 30 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        render(
            () => (
                <VirtualScrollViewport ref={viewportEl} style={{ height: '300px', overflow: 'auto' }}>
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb" ref={controller}>
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Out-of-bounds indices
        controller.scrollToIndex(-1);
        expect(errorSpy).toHaveBeenCalledWith(
            'EstimatedRecordSizeStrategy.scrollToIndex(-1): Index is out of bounds or not currently reachable.'
        );
        expect(viewportEl.scrollTop).toBe(0);

        controller.scrollToIndex(30);
        expect(errorSpy).toHaveBeenCalledWith(
            'EstimatedRecordSizeStrategy.scrollToIndex(30): Index is out of bounds or not currently reachable.'
        );
        expect(viewportEl.scrollTop).toBe(0);

        // Unreachable index (only indices 0..23 are rendered initially)
        controller.scrollToIndex(25);
        expect(errorSpy).toHaveBeenCalledWith(
            'EstimatedRecordSizeStrategy.scrollToIndex(25): Index is out of bounds or not currently reachable.'
        );
        expect(viewportEl.scrollTop).toBe(0);

        errorSpy.mockRestore();
    });
////////////////////////
    it('Should scroll to start, middle, and end items of records with recordLength = 3 (Element viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 3 });
        const items = Array.from({ length: 60 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport ref={viewportEl} style={{ height: '300px', overflow: 'auto' }}>
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="verticalTtb"
                        ref={controller}
                        containerSetup={(container, expander) => {
                            container.style.display = 'flex';
                            container.style.flexDirection = 'row';
                            container.style.flexWrap = 'wrap';
                            container.style.alignContent = 'flex-start';
                            container.style.flexShrink = '0';
                            container.style.width = '300px';
                            expander.style.width = '100%';
                            expander.style.flexShrink = '0';
                        }}
                    >
                        {(item) => <div style={{ width: '100px', height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 1. Scroll forward to the first item of record 6 (index 18 -> 6 * 50 = 300px)
        controller.scrollToIndex(18);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(300);
        expect(strategy.startIndex).toBe(12);

        // 2. Scroll backward to the middle item of record 4 (index 13 -> 4 * 50 = 200px)
        controller.scrollToIndex(13);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(200);
        expect(strategy.startIndex).toBe(6);

        // 3. Scroll forward to the last item of record 8 (index 26 -> 8 * 50 = 400px)
        controller.scrollToIndex(26);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(400);
        expect(strategy.startIndex).toBe(18);
    });
//////////////////////////
    it('Should scroll to start, middle, and end items of records with recordLength = 3 (Element viewport, verticalBtt).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 3 });
        const items = Array.from({ length: 60 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'column-reverse' }}
                >
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="verticalBtt"
                        ref={controller}
                        containerSetup={(container, expander) => {
                            container.style.display = 'flex';
                            container.style.flexDirection = 'row-reverse';
                            container.style.flexWrap = 'wrap-reverse';
                            container.style.alignContent = 'flex-start';
                            container.style.flexShrink = '0';
                            container.style.width = '300px';
                            expander.style.width = '100%';
                            expander.style.flexShrink = '0';
                        }}
                    >
                        {(item) => <div style={{ width: '100px', height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 1. Scroll forward to the first item of record 6 (index 18 -> 300px)
        controller.scrollToIndex(18);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(-300);
        expect(strategy.startIndex).toBe(12);

        // 2. Scroll backward to the middle item of record 4 (index 13 -> 200px)
        controller.scrollToIndex(13);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(-200);
        expect(strategy.startIndex).toBe(6);

        // 3. Scroll forward to the last item of record 8 (index 26 -> 400px)
        controller.scrollToIndex(26);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(-400);
        expect(strategy.startIndex).toBe(18);
    });
/////////////////
    it('Should scroll to start, middle, and end items of records with recordLength = 3 (Element viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 3 });
        const items = Array.from({ length: 60 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport ref={viewportEl} style={{ width: '300px', height: '300px', overflow: 'auto' }}>
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="horizontalLtr"
                        ref={controller}
                        containerSetup={(container, expander) => {
                            container.style.display = 'flex';
                            container.style.flexDirection = 'column';
                            container.style.flexWrap = 'wrap';
                            container.style.alignContent = 'flex-start';
                            container.style.flexShrink = '0';
                            container.style.height = '300px';
                            expander.style.height = '100%';
                            expander.style.flexShrink = '0';
                        }}
                    >
                        {(item) => <div style={{ width: '50px', height: '100px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 1. Scroll forward to the first item of record 6 (index 18 -> 300px)
        controller.scrollToIndex(18);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollLeft).toBe(300);
        expect(strategy.startIndex).toBe(12);

        // 2. Scroll backward to the middle item of record 4 (index 13 -> 200px)
        controller.scrollToIndex(13);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollLeft).toBe(200);
        expect(strategy.startIndex).toBe(6);

        // 3. Scroll forward to the last item of record 8 (index 26 -> 400px)
        controller.scrollToIndex(26);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollLeft).toBe(400);
        expect(strategy.startIndex).toBe(18);
    });
////////////////////
    it('Should scroll to start, middle, and end items of records with recordLength = 3 (Element viewport, horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 3 });
        const items = Array.from({ length: 60 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'row-reverse' }}
                >
                    <VirtualFor
                        each={items}
                        strategy={strategy}
                        orientation="horizontalRtl"
                        ref={controller}
                        containerSetup={(container, expander) => {
                            container.style.display = 'flex';
                            container.style.flexDirection = 'column-reverse';
                            container.style.flexWrap = 'wrap-reverse';
                            container.style.alignContent = 'flex-start';
                            container.style.flexShrink = '0';
                            container.style.height = '300px';
                            expander.style.height = '100%';
                            expander.style.flexShrink = '0';
                        }}
                    >
                        {(item) => <div style={{ width: '50px', height: '100px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 1. Scroll forward to the first item of record 6 (index 18 -> 300px)
        controller.scrollToIndex(18);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollLeft).toBe(-300); //
        expect(strategy.startIndex).toBe(12);

        // 2. Scroll backward to the middle item of record 4 (index 13 -> 200px)
        controller.scrollToIndex(13);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollLeft).toBe(-200);
        expect(strategy.startIndex).toBe(6);

        // 3. Scroll forward to the last item of record 8 (index 26 -> 400px)
        controller.scrollToIndex(26);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollLeft).toBe(-400);
        expect(strategy.startIndex).toBe(18);
    });
///////////////////////
    it('Should support all scroll alignment modes forward and backward sequentially (Element viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 30 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport ref={viewportEl} style={{ height: '300px', overflow: 'auto' }}>
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb" ref={controller}>
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 1. align: 'start' forward -> index 7 (7 * 50 = 350)
        controller.scrollToIndex(7, { align: 'start' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(350);

        // 2. align: 'start' backward -> index 5 (5 * 50 = 250)
        controller.scrollToIndex(5, { align: 'start' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(250);

        // 3. align: 'center' forward -> index 9 (450 - 125 = 325)
        controller.scrollToIndex(9, { align: 'center' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(325);

        // 4. align: 'center' backward -> index 6 (300 - 125 = 175)
        controller.scrollToIndex(6, { align: 'center' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(175);

        // 5. align: 'end' forward -> index 9 (450 - 250 = 200)
        controller.scrollToIndex(9, { align: 'end' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(200);

        // 6. align: 'end' backward -> index 6 (300 - 250 = 50)
        controller.scrollToIndex(6, { align: 'end' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(50);

        // 7. align: 'auto' forward -> index 7 (350..400 outside 50..350 -> 400 - 300 = 100)
        controller.scrollToIndex(7, { align: 'auto' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(100);

        // 8. align: 'auto' backward -> index 1 (50..100 outside 100..400 -> 50)
        controller.scrollToIndex(1, { align: 'auto' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(50);
    });
///////////////////////////
    it('Should support all scroll alignment modes forward and backward sequentially (Element viewport, verticalBtt).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 30 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'column-reverse' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="verticalBtt" ref={controller}>
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 1. align: 'start' forward -> index 7 (7 * 50 = 350 -> -350)
        controller.scrollToIndex(7, { align: 'start' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(-350);

        // 2. align: 'start' backward -> index 5 (5 * 50 = 250 -> -250)
        controller.scrollToIndex(5, { align: 'start' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(-250);

        // 3. align: 'center' forward -> index 9 (450 - 125 = 325 -> -325)
        controller.scrollToIndex(9, { align: 'center' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(-325);

        // 4. align: 'center' backward -> index 6 (300 - 125 = 175 -> -175)
        controller.scrollToIndex(6, { align: 'center' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(-175);

        // 5. align: 'end' forward -> index 9 (450 - 250 = 200 -> -200)
        controller.scrollToIndex(9, { align: 'end' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(-200);

        // 6. align: 'end' backward -> index 6 (300 - 250 = 50 -> -50)
        controller.scrollToIndex(6, { align: 'end' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(-50);

        // 7. align: 'auto' forward -> index 7 (350..400 outside 50..350 -> 400 - 300 = 100 -> -100)
        controller.scrollToIndex(7, { align: 'auto' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(-100);

        // 8. align: 'auto' backward -> index 1 (50..100 outside 100..400 -> 50 -> -50)
        controller.scrollToIndex(1, { align: 'auto' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(-50);
    });
////////////////////////
    it('Should support all scroll alignment modes forward and backward sequentially (Element viewport, horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 30 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '100px', overflow: 'auto', display: 'flex', 'flex-direction': 'row-reverse' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalRtl" ref={controller}>
                        {(item) => <div style={{ width: '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 1. align: 'start' forward -> index 7 (7 * 50 = 350 -> -350)
        controller.scrollToIndex(7, { align: 'start' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(-350);

        // 2. align: 'start' backward -> index 5 (5 * 50 = 250 -> -250)
        controller.scrollToIndex(5, { align: 'start' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(-250);

        // 3. align: 'center' forward -> index 9 (450 - 125 = 325 -> -325)
        controller.scrollToIndex(9, { align: 'center' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(-325);

        // 4. align: 'center' backward -> index 6 (300 - 125 = 175 -> -175)
        controller.scrollToIndex(6, { align: 'center' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(-175);

        // 5. align: 'end' forward -> index 9 (450 - 250 = 200 -> -200)
        controller.scrollToIndex(9, { align: 'end' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(-200);

        // 6. align: 'end' backward -> index 6 (300 - 250 = 50 -> -50)
        controller.scrollToIndex(6, { align: 'end' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(-50);

        // 7. align: 'auto' forward -> index 7 (350..400 outside 50..350 -> 400 - 300 = 100 -> -100)
        controller.scrollToIndex(7, { align: 'auto' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(-100);

        // 8. align: 'auto' backward -> index 1 (50..100 outside 100..400 -> 50 -> -50)
        controller.scrollToIndex(1, { align: 'auto' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(-50);
    });
//////////////////////////
    it('Should support all scroll alignment modes forward and backward sequentially (Element viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 30 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport ref={viewportEl} style={{ width: '300px', height: '100px', overflow: 'auto' }}>
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr" ref={controller}>
                        {(item) => <div style={{ width: '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 1. align: 'start' forward -> index 7 (7 * 50 = 350)
        controller.scrollToIndex(7, { align: 'start' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(350);

        // 2. align: 'start' backward -> index 5 (5 * 50 = 250)
        controller.scrollToIndex(5, { align: 'start' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(250);

        // 3. align: 'center' forward -> index 9 (450 - 125 = 325)
        controller.scrollToIndex(9, { align: 'center' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(325);

        // 4. align: 'center' backward -> index 6 (300 - 125 = 175)
        controller.scrollToIndex(6, { align: 'center' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(175);

        // 5. align: 'end' forward -> index 9 (450 - 250 = 200)
        controller.scrollToIndex(9, { align: 'end' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(200);

        // 6. align: 'end' backward -> index 6 (300 - 250 = 50)
        controller.scrollToIndex(6, { align: 'end' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(50);

        // 7. align: 'auto' forward -> index 7 (350..400 outside 50..350 -> 400 - 300 = 100)
        controller.scrollToIndex(7, { align: 'auto' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(100);

        // 8. align: 'auto' backward -> index 1 (50..100 outside 100..400 -> 50)
        controller.scrollToIndex(1, { align: 'auto' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(50);
    });
/////////////////////////
    it('Should scroll to the start of the scroll axis (Element viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport ref={viewportEl} style={{ height: '300px', overflow: 'auto' }}>
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb" ref={controller}>
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(500);

        controller.scrollToStart();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(0);
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderOffset).toBe(0);
    });
////////////////////////
    it('Should scroll to the start of the scroll axis (Element viewport, verticalBtt).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'column-reverse' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="verticalBtt" ref={controller}>
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollTop).toBe(-500);

        controller.scrollToStart();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(0);
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderOffset).toBe(0);
    });
///////////////////////
    it('Should scroll to the start of the scroll axis (Element viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport ref={viewportEl} style={{ width: '300px', height: '100px', overflow: 'auto' }}>
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr" ref={controller}>
                        {(item) => <div style={{ width: '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(500);

        controller.scrollToStart();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollLeft).toBe(0);
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderOffset).toBe(0);
    });
////////////////////////
    it('Should scroll to the start of the scroll axis (Element viewport, horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '100px', overflow: 'auto', display: 'flex', 'flex-direction': 'row-reverse' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalRtl" ref={controller}>
                        {(item) => <div style={{ width: '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(viewportEl.scrollLeft).toBe(-500);

        controller.scrollToStart();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollLeft).toBe(0);
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderOffset).toBe(0);
    });
////////////////////////
    it('Should apply the additional pixel offset option when calling scrollToIndex() (Element viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 30 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport ref={viewportEl} style={{ height: '300px', overflow: 'auto' }}>
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb" ref={controller}>
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Scroll forward to index 7 (350px) with offset: -40 (e.g., sticky header) -> 310px
        controller.scrollToIndex(7, { align: 'start', offset: -40 });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(310);

        // Scroll backward to index 5 (250px) with offset: 25 -> 275px
        controller.scrollToIndex(5, { align: 'start', offset: 25 });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(275);
    });

    it('Should log console.error and not scroll when scrollToEnd() is called while the end of the list is not rendered.', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        render(
            () => (
                <VirtualScrollViewport ref={viewportEl} style={{ height: '300px', overflow: 'auto' }}>
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb" ref={controller}>
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(controller.fullyScrollable).toBe(false);

        controller.scrollToEnd();
        expect(errorSpy).toHaveBeenCalledWith(
            'EstimatedRecordSizeStrategy.scrollToEnd(): Cannot scroll to the end because the end of the list is not currently rendered.'
        );
        expect(viewportEl.scrollTop).toBe(0);

        errorSpy.mockRestore();
    });
/////////////////////////////////
    it('Should scroll to the end of the scroll axis when the end of the list is rendered (Element viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport ref={viewportEl} style={{ height: '300px', overflow: 'auto' }}>
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb" ref={controller}>
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Scroll close enough to the end so the last item (index 19) is rendered
        controller.scrollToOffset(600);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToEnd();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(700);
    });
/////////////////////////
    it('Should scroll to the end of the scroll axis when the end of the list is rendered (Element viewport, verticalBtt).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'column-reverse' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="verticalBtt" ref={controller}>
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToOffset(600);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToEnd();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollTop).toBe(-700);
    });
///////////////////////////
    it('Should scroll to the end of the scroll axis when the end of the list is rendered (Element viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport ref={viewportEl} style={{ width: '300px', height: '100px', overflow: 'auto' }}>
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr" ref={controller}>
                        {(item) => <div style={{ width: '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToOffset(600);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToEnd();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollLeft).toBe(700);
    });
/////////////////////////////
    it('Should scroll to the end of the scroll axis when the end of the list is rendered (Element viewport, horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let viewportEl!: HTMLDivElement;
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport
                    ref={viewportEl}
                    style={{ width: '300px', height: '100px', overflow: 'auto', display: 'flex', 'flex-direction': 'row-reverse' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalRtl" ref={controller}>
                        {(item) => <div style={{ width: '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToOffset(600);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToEnd();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(viewportEl.scrollLeft).toBe(-700);
    });

    it('Should return undefined from getItemOffset() when the index is out of bounds or not currently reachable.', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        // Before attachment -> undefined
        expect(strategy.getItemOffset(0)).toBeUndefined();

        render(
            () => (
                <VirtualScrollViewport style={{ height: '300px', overflow: 'auto' }}>
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb" ref={controller}>
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Out-of-bounds indices
        expect(controller.getItemOffset(-1)).toBeUndefined();
        expect(controller.getItemOffset(20)).toBeUndefined();
        expect(controller.getItemOffset(100)).toBeUndefined();

        // Reachable range initially is 0..7 (300px viewport + 100px buffer = 8 items * 50px)
        expect(controller.getItemOffset(8)).toBeUndefined();
        expect(controller.getItemOffset(15)).toBeUndefined();
    });

    it('Should return the exact item offset relative to the container start (Element viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport style={{ height: '300px', overflow: 'auto' }}>
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb" ref={controller}>
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(controller.getItemOffset(0)).toBe(0);
        expect(controller.getItemOffset(5)).toBe(250);

        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(controller.getItemOffset(8)).toBe(-100);
        expect(controller.getItemOffset(14)).toBe(200);
    });

    it('Should return the exact item offset relative to the viewport start (Element viewport, verticalBtt).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport
                    style={{ height: '300px', overflow: 'auto', display: 'flex', 'flex-direction': 'column-reverse' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="verticalBtt" ref={controller}>
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(controller.getItemOffset(0)).toBe(0);
        expect(controller.getItemOffset(5)).toBe(250);

        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(controller.getItemOffset(8)).toBe(-100);
        expect(controller.getItemOffset(14)).toBe(200);
    });

    it('Should return the exact item offset relative to the viewport start (Element viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport style={{ width: '300px', height: '100px', overflow: 'auto' }}>
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr" ref={controller}>
                        {(item) => <div style={{ width: '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(controller.getItemOffset(0)).toBe(0);
        expect(controller.getItemOffset(5)).toBe(250);

        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(controller.getItemOffset(8)).toBe(-100);
        expect(controller.getItemOffset(14)).toBe(200);
    });

    it('Should return the exact item offset relative to the viewport start (Element viewport, horizontalRtl).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualScrollViewport
                    style={{ width: '300px', height: '100px', overflow: 'auto', display: 'flex', 'flex-direction': 'row-reverse' }}
                >
                    <VirtualFor each={items} strategy={strategy} orientation="horizontalRtl" ref={controller}>
                        {(item) => <div style={{ width: '50px', height: '100%' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(controller.getItemOffset(0)).toBe(0);
        expect(controller.getItemOffset(5)).toBe(250);

        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(controller.getItemOffset(8)).toBe(-100);
        expect(controller.getItemOffset(14)).toBe(200);
    });

    it('Should accurately report whether an index is currently reachable via isIndexReachable().', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 20 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        // Before attachment -> false
        expect(strategy.isIndexReachable(0)).toBe(false);

        render(
            () => (
                <VirtualScrollViewport style={{ height: '300px', overflow: 'auto' }}>
                    <VirtualFor each={items} strategy={strategy} orientation="verticalTtb" ref={controller}>
                        {(item) => <div style={{ height: '50px' }}>{item}</div>}
                    </VirtualFor>
                </VirtualScrollViewport>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Out-of-bounds indices
        expect(controller.isIndexReachable(-1)).toBe(false);
        expect(controller.isIndexReachable(20)).toBe(false);

        // Initial rendered range: 0..7 (300px viewport + 100px buffer = 8 items * 50px)
        expect(controller.isIndexReachable(0)).toBe(true);
        expect(controller.isIndexReachable(7)).toBe(true);
        expect(controller.isIndexReachable(8)).toBe(false);

        // Scroll to 500px -> rendered range shifts to 8..17
        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(controller.isIndexReachable(7)).toBe(false);
        expect(controller.isIndexReachable(8)).toBe(true);
        expect(controller.isIndexReachable(17)).toBe(true);
        expect(controller.isIndexReachable(18)).toBe(false);
    });

    it('Should scroll to the target offset (Window viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="verticalTtb" ref={controller}>
                    {(item) => <div style={{ height: '50px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollY).toBe(500);
        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(400);
    });

    it('Should scroll to the target offset (Window viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr" ref={controller}>
                    {(item) => <div style={{ width: '50px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollX).toBe(500);
        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(400);
    });

    it('Should scroll to the target offset (Window viewport, horizontalRtl).', async () => {
        document.documentElement.dir = 'rtl';
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor
                    each={items}
                    strategy={strategy}
                    orientation="horizontalRtl"
                    ref={controller}
                    containerSetup={(container, expander) => {
                        container.style.display = 'flex';
                        container.style.flexDirection = 'row';
                        container.style.justifyContent = 'flex-start';
                        container.style.flexShrink = '0';
                        container.style.overflow = 'auto';
                        expander.style.flexShrink = '0';
                    }}
                >
                    {(item) => <div style={{ width: '50px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollX).toBe(-500);
        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(400);
    });

    it('Should scroll by relative offset twice (Window viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="verticalTtb" ref={controller}>
                    {(item) => <div style={{ height: '50px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollByOffset(300);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollY).toBe(300);
        expect(strategy.startIndex).toBe(4);
        expect(strategy.renderOffset).toBe(200);

        controller.scrollByOffset(200);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollY).toBe(500);
        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(400);
    });

    it('Should scroll by relative offset twice (Window viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr" ref={controller}>
                    {(item) => <div style={{ width: '50px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollByOffset(300);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollX).toBe(300);
        expect(strategy.startIndex).toBe(4);
        expect(strategy.renderOffset).toBe(200);

        controller.scrollByOffset(200);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollX).toBe(500);
        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(400);
    });

    it('Should scroll by relative offset twice (Window viewport, horizontalRtl).', async () => {
        document.documentElement.dir = 'rtl';
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor
                    each={items}
                    strategy={strategy}
                    orientation="horizontalRtl"
                    ref={controller}
                    containerSetup={(container, expander) => {
                        container.style.display = 'flex';
                        container.style.flexDirection = 'row';
                        container.style.justifyContent = 'flex-start';
                        container.style.flexShrink = '0';
                        expander.style.flexShrink = '0';
                    }}
                >
                    {(item) => <div style={{ width: '50px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollByOffset(300);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollX).toBe(-300);
        expect(strategy.startIndex).toBe(4);
        expect(strategy.renderOffset).toBe(200);

        controller.scrollByOffset(200);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollX).toBe(-500);
        expect(strategy.startIndex).toBe(8);
        expect(strategy.renderOffset).toBe(400);
    });

    it('Should scroll to start, middle, and end items of records with recordLength = 3 (Window viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 3 });
        const items = Array.from({ length: 120 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor
                    each={items}
                    strategy={strategy}
                    orientation="verticalTtb"
                    ref={controller}
                    containerSetup={(container, expander) => {
                        container.style.display = 'flex';
                        container.style.flexDirection = 'row';
                        container.style.flexWrap = 'wrap';
                        container.style.alignContent = 'flex-start';
                        container.style.flexShrink = '0';
                        container.style.width = '300px';
                        expander.style.width = '100%';
                        expander.style.flexShrink = '0';
                    }}
                >
                    {(item) => <div style={{ width: '100px', height: '50px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 1. Scroll forward to the first item of record 6 (index 18 -> 6 * 50 = 300px)
        controller.scrollToIndex(18);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollY).toBe(300);
        expect(strategy.startIndex).toBe(12);

        // 2. Scroll backward to the middle item of record 4 (index 13 -> 4 * 50 = 200px)
        controller.scrollToIndex(13);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollY).toBe(200);
        expect(strategy.startIndex).toBe(6);

        // 3. Scroll forward to the last item of record 8 (index 26 -> 8 * 50 = 400px)
        controller.scrollToIndex(26);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollY).toBe(400);
        expect(strategy.startIndex).toBe(18);
    });

    it('Should scroll to start, middle, and end items of records with recordLength = 3 (Window viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 3 });
        const items = Array.from({ length: 120 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor
                    each={items}
                    strategy={strategy}
                    orientation="horizontalLtr"
                    ref={controller}
                    containerSetup={(container, expander) => {
                        container.style.display = 'flex';
                        container.style.flexDirection = 'column';
                        container.style.flexWrap = 'wrap';
                        container.style.alignContent = 'flex-start';
                        container.style.flexShrink = '0';
                        container.style.height = '300px';
                        expander.style.height = '100%';
                        expander.style.flexShrink = '0';
                    }}
                >
                    {(item) => <div style={{ width: '50px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 1. Scroll forward to the first item of record 6 (index 18 -> 300px)
        controller.scrollToIndex(18);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollX).toBe(300);
        expect(strategy.startIndex).toBe(12);

        // 2. Scroll backward to the middle item of record 4 (index 13 -> 200px)
        controller.scrollToIndex(13);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollX).toBe(200);
        expect(strategy.startIndex).toBe(6);

        // 3. Scroll forward to the last item of record 8 (index 26 -> 400px)
        controller.scrollToIndex(26);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollX).toBe(400);
        expect(strategy.startIndex).toBe(18);
    });

    it('Should scroll to start, middle, and end items of records with recordLength = 3 (Window viewport, horizontalRtl).', async () => {
        document.documentElement.dir = 'rtl';
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 3 });
        const items = Array.from({ length: 120 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor
                    each={items}
                    strategy={strategy}
                    orientation="horizontalRtl"
                    ref={controller}
                    containerSetup={(container, expander) => {
                        container.style.display = 'flex';
                        container.style.flexDirection = 'column';
                        container.style.flexWrap = 'wrap';
                        container.style.alignContent = 'flex-start';
                        container.style.flexShrink = '0';
                        container.style.height = '300px';
                        expander.style.height = '100%';
                        expander.style.flexShrink = '0';
                    }}
                >
                    {(item) => <div style={{ width: '50px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // 1. Scroll forward to the first item of record 6 (index 18 -> 300px)
        controller.scrollToIndex(18);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollX).toBe(-300);
        expect(strategy.startIndex).toBe(12);

        // 2. Scroll backward to the middle item of record 4 (index 13 -> 200px)
        controller.scrollToIndex(13);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollX).toBe(-200);
        expect(strategy.startIndex).toBe(6);

        // 3. Scroll forward to the last item of record 8 (index 26 -> 400px)
        controller.scrollToIndex(26);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollX).toBe(-400);
        expect(strategy.startIndex).toBe(18);
    });

    it('Should support all scroll alignment modes forward and backward sequentially (Window viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 60 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="verticalTtb" ref={controller}>
                    {(item) => <div style={{ height: '50px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        const viewportSize = window.innerHeight;
        const itemSize = 50;

        // 1. align: 'start' forward -> index 7 (7 * 50 = 350)
        controller.scrollToIndex(7, { align: 'start' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollY).toBe(350);

        // 2. align: 'start' backward -> index 5 (5 * 50 = 250)
        controller.scrollToIndex(5, { align: 'start' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollY).toBe(250);

        // 3. align: 'center' forward -> index 9
        const expectedCenter9 = 9 * itemSize - (viewportSize - itemSize) / 2;
        controller.scrollToIndex(9, { align: 'center' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollY).toBe(expectedCenter9);

        // 4. align: 'center' backward -> index 6
        const expectedCenter6 = Math.max(0, 6 * itemSize - (viewportSize - itemSize) / 2);
        controller.scrollToIndex(6, { align: 'center' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollY).toBe(expectedCenter6);

        // 5. align: 'end' forward -> index 15
        const expectedEnd15 = Math.max(0, 15 * itemSize - (viewportSize - itemSize));
        controller.scrollToIndex(15, { align: 'end' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollY).toBe(expectedEnd15);

        // 6. align: 'end' backward -> index 12
        const expectedEnd12 = Math.max(0, 12 * itemSize - (viewportSize - itemSize));
        controller.scrollToIndex(12, { align: 'end' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollY).toBe(expectedEnd12);

        // 7. align: 'auto' forward -> index 16 (bottom edge aligns with viewport end)
        const expectedAuto16 = (16 + 1) * itemSize - viewportSize;
        controller.scrollToIndex(16, { align: 'auto' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollY).toBe(expectedAuto16);

        // 8. align: 'auto' backward -> index 2 (top edge aligns with viewport start: 2 * 50 = 100)
        controller.scrollToIndex(2, { align: 'auto' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollY).toBe(100);
    });

    it('Should support all scroll alignment modes forward and backward sequentially (Window viewport, horizontalRtl).', async () => {
        document.documentElement.dir = 'rtl';
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 80 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor
                    each={items}
                    strategy={strategy}
                    orientation="horizontalRtl"
                    ref={controller}
                    containerSetup={(container, expander) => {
                        container.style.display = 'flex';
                        container.style.flexDirection = 'row';
                        container.style.justifyContent = 'flex-start';
                        container.style.flexShrink = '0';
                        expander.style.flexShrink = '0';
                    }}
                >
                    {(item) => <div style={{ width: '50px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        const viewportSize = window.innerWidth;
        const itemSize = 50;

        // 1. align: 'start' forward -> index 7 (7 * 50 = 350 -> -350)
        controller.scrollToIndex(7, { align: 'start' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(-350);

        // 2. align: 'start' backward -> index 5 (5 * 50 = 250 -> -250)
        controller.scrollToIndex(5, { align: 'start' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(-250);

        // 3. align: 'center' forward -> index 18
        const expectedCenter18 = 18 * itemSize - (viewportSize - itemSize) / 2;
        controller.scrollToIndex(18, { align: 'center' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(-expectedCenter18);

        // 4. align: 'center' backward -> index 15
        const expectedCenter15 = 15 * itemSize - (viewportSize - itemSize) / 2;
        controller.scrollToIndex(15, { align: 'center' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(-expectedCenter15);

        // 5. align: 'end' forward -> index 30
        const expectedEnd30 = 30 * itemSize - (viewportSize - itemSize);
        controller.scrollToIndex(30, { align: 'end' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(-expectedEnd30);

        // 6. align: 'end' backward -> index 27
        const expectedEnd27 = 27 * itemSize - (viewportSize - itemSize);
        controller.scrollToIndex(27, { align: 'end' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(-expectedEnd27);

        // 7. align: 'auto' forward -> index 29 (rendered in buffer, partially/fully past viewport end)
        const expectedAuto29 = (29 + 1) * itemSize - viewportSize;
        controller.scrollToIndex(29, { align: 'auto' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(-expectedAuto29);

        // 8. align: 'auto' backward -> index 2 (2 * 50 = 100 -> -100)
        controller.scrollToIndex(2, { align: 'auto' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(-100);
    });

    it('Should support all scroll alignment modes forward and backward sequentially (Window viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 80 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr" ref={controller}>
                    {(item) => <div style={{ width: '50px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        const viewportSize = window.innerWidth;
        const itemSize = 50;

        // 1. align: 'start' forward -> index 7 (7 * 50 = 350)
        controller.scrollToIndex(7, { align: 'start' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(350);

        // 2. align: 'start' backward -> index 5 (5 * 50 = 250)
        controller.scrollToIndex(5, { align: 'start' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(250);

        // 3. align: 'center' forward -> index 18
        const expectedCenter18 = 18 * itemSize - (viewportSize - itemSize) / 2;
        controller.scrollToIndex(18, { align: 'center' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(expectedCenter18);

        // 4. align: 'center' backward -> index 15
        const expectedCenter15 = 15 * itemSize - (viewportSize - itemSize) / 2;
        controller.scrollToIndex(15, { align: 'center' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(expectedCenter15);

        // 5. align: 'end' forward -> index 30
        const expectedEnd30 = 30 * itemSize - (viewportSize - itemSize);
        controller.scrollToIndex(30, { align: 'end' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(expectedEnd30);

        // 6. align: 'end' backward -> index 27
        const expectedEnd27 = 27 * itemSize - (viewportSize - itemSize);
        controller.scrollToIndex(27, { align: 'end' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(expectedEnd27);

        // 7. align: 'auto' forward -> index 29
        const expectedAuto29 = (29 + 1) * itemSize - viewportSize;
        controller.scrollToIndex(29, { align: 'auto' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(expectedAuto29);

        // 8. align: 'auto' backward -> index 2 (2 * 50 = 100)
        controller.scrollToIndex(2, { align: 'auto' });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(100);
    });

    it('Should scroll to the start of the scroll axis (Window viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="verticalTtb" ref={controller}>
                    {(item) => <div style={{ height: '50px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollY).toBe(500);

        controller.scrollToStart();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollY).toBe(0);
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderOffset).toBe(0);
    });

    it('Should scroll to the start of the scroll axis (Window viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr" ref={controller}>
                    {(item) => <div style={{ width: '50px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(500);

        controller.scrollToStart();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollX).toBe(0);
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderOffset).toBe(0);
    });

    it('Should scroll to the start of the scroll axis (Window viewport, horizontalRtl).', async () => {
        document.documentElement.dir = 'rtl';
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor
                    each={items}
                    strategy={strategy}
                    orientation="horizontalRtl"
                    ref={controller}
                    containerSetup={(container, expander) => {
                        container.style.display = 'flex';
                        container.style.flexDirection = 'row';
                        container.style.justifyContent = 'flex-start';
                        container.style.flexShrink = '0';
                        expander.style.flexShrink = '0';
                    }}
                >
                    {(item) => <div style={{ width: '50px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();
        expect(window.scrollX).toBe(-500);

        controller.scrollToStart();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollX).toBe(0);
        expect(strategy.startIndex).toBe(0);
        expect(strategy.renderOffset).toBe(0);
    });

    it('Should apply the additional pixel offset option when calling scrollToIndex() (Window viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="verticalTtb" ref={controller}>
                    {(item) => <div style={{ height: '50px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        // Scroll forward to index 7 (350px) with offset: -40 (e.g., sticky header) -> 310px
        controller.scrollToIndex(7, { align: 'start', offset: -40 });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollY).toBe(310);

        // Scroll backward to index 5 (250px) with offset: 25 -> 275px
        controller.scrollToIndex(5, { align: 'start', offset: 25 });
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollY).toBe(275);
    });

    it('Should scroll to the end of the scroll axis when the end of the list is rendered (Window viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 60 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="verticalTtb" ref={controller}>
                    {(item) => <div style={{ height: '50px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        const maxScroll = 3000 - window.innerHeight;

        // Scroll close enough to the end so the last item (index 59) is rendered
        controller.scrollToOffset(maxScroll - 100);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToEnd();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollY).toBe(maxScroll);
    });

    it('Should scroll to the end of the scroll axis when the end of the list is rendered (Window viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 60 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr" ref={controller}>
                    {(item) => <div style={{ width: '50px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        const maxScroll = 3000 - window.innerWidth;

        controller.scrollToOffset(maxScroll - 100);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToEnd();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollX).toBe(maxScroll);
    });

    it('Should scroll to the end of the scroll axis when the end of the list is rendered (Window viewport, horizontalRtl).', async () => {
        document.documentElement.dir = 'rtl';
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 60 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor
                    each={items}
                    strategy={strategy}
                    orientation="horizontalRtl"
                    ref={controller}
                    containerSetup={(container, expander) => {
                        container.style.display = 'flex';
                        container.style.flexDirection = 'row';
                        container.style.justifyContent = 'flex-start';
                        container.style.flexShrink = '0';
                        expander.style.flexShrink = '0';
                    }}
                >
                    {(item) => <div style={{ width: '50px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        const maxScroll = 3000 - window.innerWidth;

        controller.scrollToOffset(maxScroll - 100);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        controller.scrollToEnd();
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(window.scrollX).toBe(-maxScroll);
    });

    it('Should return the exact item offset relative to the viewport start (Window viewport, verticalTtb).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="verticalTtb" ref={controller}>
                    {(item) => <div style={{ height: '50px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(controller.getItemOffset(0)).toBe(0);
        expect(controller.getItemOffset(5)).toBe(250);

        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(controller.getItemOffset(8)).toBe(-100);
        expect(controller.getItemOffset(14)).toBe(200);
    });

    it('Should return the exact item offset relative to the viewport start (Window viewport, horizontalLtr).', async () => {
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} orientation="horizontalLtr" ref={controller}>
                    {(item) => <div style={{ width: '50px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(controller.getItemOffset(0)).toBe(0);
        expect(controller.getItemOffset(5)).toBe(250);

        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(controller.getItemOffset(8)).toBe(-100);
        expect(controller.getItemOffset(14)).toBe(200);
    });

    it('Should return the exact item offset relative to the viewport start (Window viewport, horizontalRtl).', async () => {
        document.documentElement.dir = 'rtl';
        const strategy = new _EstimatedRecordSizeStrategy({ estimatedSize: 50, bufferPx: 100, recordLength: 1 });
        const items = Array.from({ length: 40 }, (_, i) => i);
        let controller!: VirtualScrollViewportController;

        render(
            () => (
                <VirtualFor
                    each={items}
                    strategy={strategy}
                    orientation="horizontalRtl"
                    ref={controller}
                    containerSetup={(container, expander) => {
                        container.style.display = 'flex';
                        container.style.flexDirection = 'row';
                        container.style.justifyContent = 'flex-start';
                        container.style.flexShrink = '0';
                        expander.style.flexShrink = '0';
                    }}
                >
                    {(item) => <div style={{ width: '50px', height: '100px' }}>{item}</div>}
                </VirtualFor>
            ),
            document.body.appendChild(document.createElement('div'))
        );

        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(controller.getItemOffset(0)).toBe(0);
        expect(controller.getItemOffset(5)).toBe(250);

        controller.scrollToOffset(500);
        await Awaiter.afterAnimationFrame();
        await Awaiter.afterAnimationFrame();

        expect(controller.getItemOffset(8)).toBe(-100);
        expect(controller.getItemOffset(14)).toBe(200);
    });
});