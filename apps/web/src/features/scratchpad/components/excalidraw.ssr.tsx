/**
 * Server-Side Rendering (SSR) stub for @excalidraw/excalidraw.
 * Excalidraw is strictly browser-only and accesses `window` at module evaluation time.
 * This stub prevents Node.js/Vercel serverless functions from crashing during SSR.
 */

export const Excalidraw = () => null;

export const reconcileElements = (
  localElements?: readonly any[],
  remoteElements?: readonly any[],
  _appState?: any
): any[] => {
  return (localElements as any[]) || (remoteElements as any[]) || [];
};

export const restoreElements = (
  elements?: readonly any[] | null,
  _localElements?: readonly any[] | null,
  _opts?: any
): any[] => {
  return (elements as any[]) || [];
};

export const viewportCoordsToSceneCoords = (
  { clientX, clientY }: { clientX: number; clientY: number },
  {
    zoom = { value: 1 },
    offsetLeft = 0,
    offsetTop = 0,
    scrollX = 0,
    scrollY = 0,
  }: {
    zoom?: { value: number };
    offsetLeft?: number;
    offsetTop?: number;
    scrollX?: number;
    scrollY?: number;
  }
) => ({
  x: (clientX - offsetLeft) / (zoom.value || 1) - scrollX,
  y: (clientY - offsetTop) / (zoom.value || 1) - scrollY,
});

export const getSceneVersion = (elements: readonly any[]): number => {
  if (!Array.isArray(elements)) return 0;
  return elements.reduce((acc, el) => acc + (typeof el?.version === 'number' ? el.version : 0), 0);
};

export const CaptureUpdateAction = {
  IMMEDIATELY: 'IMMEDIATELY',
  EVENTUALLY: 'EVENTUALLY',
  NEVER: 'NEVER',
} as const;

export const MainMenu = Object.assign(() => null, {
  DefaultItems: {
    SaveAsImage: () => null,
    Export: () => null,
    ClearCanvas: () => null,
    ToggleTheme: () => null,
    ChangeCanvasBackground: () => null,
    LoadScene: () => null,
    SaveToActiveFile: () => null,
    Help: () => null,
  },
  Separator: () => null,
  Item: () => null,
  ItemCustom: () => null,
  ItemLink: () => null,
  Group: () => null,
});

export const WelcomeScreen = Object.assign(() => null, {
  Hints: {
    MenuHint: () => null,
    ToolbarHint: () => null,
    HelpHint: () => null,
  },
  Center: Object.assign(() => null, {
    Heading: () => null,
    MenuItemHelp: () => null,
    MenuItemLoadScene: () => null,
    MenuItemLink: () => null,
  }),
});

export default Excalidraw;
