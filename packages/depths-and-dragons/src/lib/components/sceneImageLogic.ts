/** Image dimensions, both natural (intrinsic) and rendered (displayed). */
export interface ImageSize {
    width: number;
    height: number;
}

/** Small tolerance to ignore sub-pixel discrepancies from layout. */
const ZOOM_THRESHOLD_PX = 2;

/**
 * Whether the image is being shown smaller than its natural resolution,
 * meaning a "click to expand" affordance is meaningful. Allows a 2-pixel
 * tolerance to avoid flapping at exact-fit sizes.
 */
export function shouldOfferExpand(natural: ImageSize, rendered: ImageSize): boolean {
    return (
        natural.width > rendered.width + ZOOM_THRESHOLD_PX ||
        natural.height > rendered.height + ZOOM_THRESHOLD_PX
    );
}
