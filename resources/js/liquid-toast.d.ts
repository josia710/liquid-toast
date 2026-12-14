export type ToastState = "success" | "loading" | "error" | "warning" | "info" | "action";
export type ToastPosition = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";

export interface ToastController {
  id: string;
  update(options: ToastOptions | string): boolean;
  dismiss(): void;
  success(title: string, options?: ToastOptions): boolean;
  error(title: string, options?: ToastOptions): boolean;
  warning(title: string, options?: ToastOptions): boolean;
  info(title: string, options?: ToastOptions): boolean;
  loading(title: string, options?: ToastOptions): boolean;
  action(title: string, options?: ToastOptions): boolean;
}

export interface ToastAction {
  label: string;
  /** Runs on click. Return a promise to disable the button until it settles; return ToastOptions to morph the toast. */
  onClick?: (toast: ToastController, event: MouseEvent) => void | ToastOptions | Promise<void | ToastOptions>;
  /** Dispatch a window CustomEvent (and a Livewire event, if Livewire is on the page). */
  event?: string;
  payload?: Record<string, unknown>;
  /** Render as a link. */
  href?: string;
  /** Morph to this after the click. */
  then?: ToastOptions;
  /** Dismiss after the click. */
  dismiss?: boolean;
}

export interface ToastOptions {
  /** Stable id: showing another toast with this id morphs the existing one in place. */
  id?: string;
  title?: string;
  state?: ToastState;
  /** Alias of state, used by the Laravel side. */
  type?: ToastState;
  /** Plain text, escaped. */
  description?: string;
  /** Trusted HTML for the card. */
  html?: string;
  /** A DOM node, a <template>, or a CSS selector of a <template> to clone into the card. */
  content?: Node | string;
  /** Trusted SVG/HTML string or a node for the badge. */
  icon?: string | Node;
  /** Milliseconds; null keeps the toast until dismissed. Default 6000. */
  duration?: number | null;
  position?: ToastPosition;
  /** Pill colour; defaults to the theme fill. */
  fill?: string;
  roundness?: number;
  autopilot?: boolean | { expand?: number; collapse?: number };
  actions?: ToastAction[];
  /** Sileo-compatible single button. */
  button?: { title: string; onClick: () => void };
}

export type PromiseMessage<T> = string | ToastOptions | ((value: T) => string | ToastOptions);

export interface PromiseMessages<T> {
  loading?: string | ToastOptions;
  success?: PromiseMessage<T>;
  error?: PromiseMessage<unknown>;
  /** fetch() resolves on 4xx/5xx; by default a non-ok Response shows the error state. Set false to opt out. */
  rejectOnHttpError?: boolean;
}

export interface NotifyConfig {
  position: ToastPosition;
  duration: number | null;
  max: number;
  /** The page theme. "light" gives a dark pill. */
  theme: "light" | "dark" | "system" | "class";
  roundness: number;
  offset?: number | string | Partial<Record<"top" | "right" | "bottom" | "left", number | string>>;
  autopilot: boolean | { expand?: number; collapse?: number };
  hotkey: string | null;
  reducedMotion: "user" | "always" | "never";
  livewireEvent: string;
  label: string;
}

type Shortcut = (title: string, options?: ToastOptions) => string;

export interface ToastApi {
  (title: string, options?: ToastOptions): string;
  (options: ToastOptions): string;
  show(options: ToastOptions): string;
  success: Shortcut;
  error: Shortcut;
  warning: Shortcut;
  info: Shortcut;
  loading: Shortcut;
  action: Shortcut;
  update(id: string, options: ToastOptions | string): boolean;
  dismiss(id?: string): void;
  clear(position?: ToastPosition): void;
  promise<T>(promise: Promise<T> | (() => Promise<T>), messages: PromiseMessages<T>, options?: ToastOptions): Promise<T>;
  configure(options: Partial<NotifyConfig>): NotifyConfig;
  on(event: "shown" | "dismissed", listener: (id: string) => void): () => void;
  readonly config: NotifyConfig;
  readonly ids: string[];
}

export declare const toast: ToastApi;
export declare function init(options?: Partial<NotifyConfig>): ToastApi;
export default toast;
