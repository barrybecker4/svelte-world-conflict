export type HomePageView = 'home' | 'lobby' | 'configure';

export function targetViewAfterLeavingConfigure(previousView: HomePageView): HomePageView {
    return previousView === 'configure' ? 'home' : previousView;
}
