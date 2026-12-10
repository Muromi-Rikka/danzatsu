import { NgTemplateOutlet } from "@angular/common";
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  viewChild,
  output,
  signal,
  TemplateRef,
} from "@angular/core";
import type { OnDestroy } from "@angular/core";
import { announce } from "@ui-sdk/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { renderCostDefault } from "@danzatsu/agent-ui-core/lib/format";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/delegate-board/delegate-board.css";

export type DelegateMode = "auto" | "manual";

export interface DelegateAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: TemplateRef<unknown>;
  current?: number;
  rate?: number;
}

export interface DelegateTask {
  id: string;
  title: string;
  estimate: number;
  tools?: string[];
  agentId?: string;
}

export interface DelegateSuggestion {
  taskId: string;
  agentId: string;
}

export interface DelegateBoardProps {
  agents: DelegateAgent[];
  tasks: DelegateTask[];
  onAssign?: (taskId: string, agentId: string | null) => void;
  mode?: DelegateMode;
  defaultMode?: DelegateMode;
  onModeChange?: (mode: DelegateMode) => void;
  suggestion?: DelegateSuggestion | null;
  now?: number;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

const MINUTE = 60_000;
const LONG_TASKS = 12;
const SHOWN_CHIPS = 3;
const MOVE_MS = 480;
const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function dayStart(at: number): number {
  const date = new Date(at);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function clockWords(at: number): string {
  const date = new Date(at);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** "22:32", "Tue 22:32" or "Jan 12" — the chunk's day-aware clock. */
function clockLabel(at: number, now: number): string {
  const days = Math.round((dayStart(at) - dayStart(now)) / 86_400_000);
  if (days <= 0) return clockWords(at);
  if (days < 7) {
    return `${new Date(at).toLocaleDateString("en-US", { weekday: "short" })} ${clockWords(at)}`;
  }
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function shortMinutes(minutes: number): string {
  const total = Math.round(minutes);
  if (total < 60) return `${total}m`;
  const hours = Math.floor(total / 60);
  return hours < 24
    ? `${hours}h ${String(total % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function agentUnder(clientX: number, clientY: number): string | null {
  const target = document.elementFromPoint?.(clientX, clientY);
  return target?.closest("[data-agent]")?.getAttribute("data-agent") ?? null;
}

function overPile(clientX: number, clientY: number): boolean {
  const target = document.elementFromPoint?.(clientX, clientY);
  return target?.closest(".ui-dbc__pile") != null;
}

let nextId = 0;

/** Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
function hasListeners(output: unknown): boolean {
  if (typeof output !== "object" || output === null || !("listeners" in output)) return false;
  const listeners = (output as { listeners: unknown }).listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

@Component({
  selector: "dz-dbc-spark",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
        fill="currentColor"
      ></path>
      <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55"></circle>
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DelegateSparkMark {}

@Component({
  selector: "dz-dbc-mark",
  styles: [":where(:host) { display: contents; }"],
  template: `
    @switch (kind()) {
      @case ("notion") {
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          style="color: var(--ui-dbc-strong, var(--ui-db-ink, #000))"
        >
          <path
            d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"
          ></path>
        </svg>
      }
      @case ("github") {
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          style="color: var(--ui-dbc-strong, var(--ui-db-ink, #181717))"
        >
          <path
            d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
          ></path>
        </svg>
      }
      @case ("slack") {
        <svg viewBox="0 0 49.883 49.877" fill="none" aria-hidden="true">
          <g transform="translate(0 0)">
            <path
              d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z"
              fill="#36C5F0"
            ></path>
            <path
              d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z"
              fill="#36C5F0"
            ></path>
          </g>
          <g transform="translate(26.28 0)">
            <path
              d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z"
              fill="#2EB67D"
            ></path>
            <path
              d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z"
              fill="#2EB67D"
            ></path>
          </g>
          <g transform="translate(0 26.28)">
            <path
              d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z"
              fill="#E01E5A"
            ></path>
            <path
              d="M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z"
              fill="#E01E5A"
            ></path>
          </g>
          <g transform="translate(26.28 26.28)">
            <path
              d="M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z"
              fill="#ECB22E"
            ></path>
            <path
              d="M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z"
              fill="#ECB22E"
            ></path>
          </g>
        </svg>
      }
      @case ("figma") {
        <svg viewBox="0 0 38 57" aria-hidden="true">
          <path d="M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0Z" fill="#1ABCFE"></path>
          <path d="M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0Z" fill="#0ACF83"></path>
          <path d="M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19Z" fill="#FF7262"></path>
          <path d="M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5Z" fill="#F24E1E"></path>
          <path
            d="M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5Z"
            fill="#A259FF"
          ></path>
        </svg>
      }
      @case ("hubspot") {
        <svg viewBox="0 0 24 24" fill="#FF7A59" aria-hidden="true">
          <path
            d="M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z"
          ></path>
        </svg>
      }
      @case ("stripe") {
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect width="24" height="24" rx="6" fill="#635BFF"></rect>
          <path
            fill="#fff"
            transform="translate(5 5) scale(0.5833)"
            d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"
          ></path>
        </svg>
      }
      @case ("claude") {
        <svg viewBox="0 0 1200 1200" aria-hidden="true">
          <path
            fill="#D97757"
            d="M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z"
          ></path>
        </svg>
      }
      @case ("openai") {
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          style="color: var(--ui-dbc-strong, var(--ui-db-ink, #000))"
        >
          <path
            d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"
          ></path>
        </svg>
      }
      @case ("gemini") {
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <defs>
            <linearGradient
              [attr.id]="gradientId"
              x1="0"
              y1="24"
              x2="24"
              y2="0"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#1C7DFF"></stop>
              <stop offset="0.52" stopColor="#1C69FF"></stop>
              <stop offset="1" stopColor="#B04DFF"></stop>
            </linearGradient>
          </defs>
          <path
            [attr.fill]="'url(#' + gradientId + ')'"
            d="M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81"
          ></path>
        </svg>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DbcMark {
  readonly name = input("");
  protected readonly gradientId = `dz-dbc-gem-${nextId++}`;
  protected readonly kind = computed(() => {
    const name = this.name().toLowerCase();
    if (name === "hubspot" || name === "crm") return "hubspot";
    if (name === "anthropic") return "claude";
    if (name === "gpt") return "openai";
    return name;
  });
}

@Component({
  selector: "dz-dbc-task-parts",
  imports: [DbcMark],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span class="ui-dbc__grip">
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <circle cx="4.3" cy="3" r="0.95" fill="currentColor"></circle>
        <circle cx="7.7" cy="3" r="0.95" fill="currentColor"></circle>
        <circle cx="4.3" cy="6" r="0.95" fill="currentColor"></circle>
        <circle cx="7.7" cy="6" r="0.95" fill="currentColor"></circle>
        <circle cx="4.3" cy="9" r="0.95" fill="currentColor"></circle>
        <circle cx="7.7" cy="9" r="0.95" fill="currentColor"></circle>
      </svg>
    </span>
    <span class="ui-dbc__task-main">
      <span class="ui-dbc__task-title" dir="auto" [attr.title]="task().title">{{
        task().title
      }}</span>
      <span class="ui-dbc__task-meta">
        @if ((task().tools ?? []).length > 0) {
          <span class="ui-dbc__tools" aria-hidden="true">
            @for (tool of task().tools ?? []; track tool) {
              @if (hasMark(tool)) {
                <span class="ui-dbc__tool">
                  <dz-dbc-mark [name]="tool" />
                </span>
              }
            }
          </span>
        }
        ~{{ task().estimate }} min
      </span>
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DelegateTaskParts {
  readonly task = input.required<DelegateTask>();

  protected readonly hasMark = (name: string) =>
    [
      "notion",
      "github",
      "slack",
      "figma",
      "hubspot",
      "crm",
      "stripe",
      "claude",
      "anthropic",
      "openai",
      "gpt",
      "gemini",
    ].includes(name.toLowerCase());
}

interface ChipView {
  task: DelegateTask;
  running: boolean;
}

interface AgentView {
  agent: DelegateAgent;
  position: number;
  isTarget: boolean;
  preview: DelegateTask | undefined;
  previewUntil: number | null;
  price: number | null;
  kind: "preview" | "busy" | "free";
  until: number | null;
  shown: ChipView[];
  rest: DelegateTask[];
}

interface DragState {
  taskId: string;
  from: "pile" | "queue";
  left: number;
  top: number;
  width: number;
}

interface GripState {
  taskId: string;
  from: "pile" | "queue";
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
  width: number;
  moved: boolean;
}

@Component({
  selector: "dz-delegate-board",
  imports: [NgTemplateOutlet, DelegateSparkMark, DbcMark, DelegateTaskParts],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div #root [attr.class]="rootClass()" [attr.data-dragging]="drag() ? '' : null">
      <div class="ui-dbc__card">
        <header class="ui-dbc__bar">
          <span class="ui-dbc__spark"><dz-dbc-spark /></span>
          <span class="ui-dbc__title" dir="auto" [attr.title]="title()">{{ title() }}</span>
          <span class="ui-dbc__hint">
            {{
              modeValue() === "auto"
                ? "New tasks go to whoever is free first"
                : "Drag a task onto an agent"
            }}
          </span>
          <button
            type="button"
            role="switch"
            [attr.aria-checked]="modeValue() === 'auto'"
            class="ui-dbc__auto"
            (click)="toggleMode()"
          >
            <span class="ui-dbc__auto-label">Auto</span>
            <span class="ui-dbc__switch" aria-hidden="true"><span></span></span>
          </button>
        </header>
        <div class="ui-dbc__body">
          <section
            class="ui-dbc__pile"
            data-pile=""
            [attr.aria-labelledby]="pileId"
            [attr.data-over]="over() === 'pile' && drag()?.from === 'queue' ? '' : null"
          >
            <h4 class="ui-dbc__head" [id]="pileId">
              Unassigned <span class="ui-dbc__count">{{ unassigned().length }}</span>
            </h4>
            <ul
              class="ui-dbc__tasks"
              [attr.data-long]="unassigned().length > LONG_TASKS ? '' : null"
            >
              @for (task of unassigned(); track task.id) {
                <li class="ui-dbc__task-slot">
                  <button
                    type="button"
                    class="ui-dbc__task"
                    [attr.data-task-id]="task.id"
                    [attr.data-dragging]="drag()?.taskId === task.id ? '' : null"
                    [attr.data-picked]="
                      picked() === task.id || suggestion()?.taskId === task.id ? '' : null
                    "
                    [attr.aria-describedby]="howId"
                    (pointerdown)="beginDrag($event, task, 'pile')"
                    (keydown)="keys($event, task)"
                  >
                    <dz-dbc-task-parts [task]="task" />
                  </button>
                </li>
              }
              @if (unassigned().length === 0) {
                <li class="ui-dbc__empty">Everything is handed out</li>
              }
            </ul>
          </section>
          <section class="ui-dbc__agents" [attr.aria-labelledby]="agentsId">
            <h4 class="ui-dbc__head" [id]="agentsId">
              Agents
              @if (totalSpend() > 0) {
                <span class="ui-dbc__spend">{{ renderCost()(totalSpend()) }} in queues</span>
              }
            </h4>
            <ul class="ui-dbc__roster">
              @for (view of roster(); track view.agent.id) {
                <li
                  class="ui-dbc__agent"
                  [attr.data-agent]="view.agent.id"
                  [attr.data-target]="view.isTarget ? '' : null"
                >
                  <span class="ui-dbc__avatar" [attr.data-logo]="view.agent.avatar ? '' : null">
                    @if (view.agent.avatar; as avatar) {
                      <ng-container *ngTemplateOutlet="avatar" />
                    } @else {
                      {{ view.agent.name.slice(0, 1) }}
                    }
                  </span>
                  <span class="ui-dbc__who">
                    <span class="ui-dbc__name-line">
                      <span class="ui-dbc__name" dir="auto" [attr.title]="view.agent.name">{{
                        view.agent.name
                      }}</span>
                      <span class="ui-dbc__key" aria-hidden="true">{{ view.position + 1 }}</span>
                    </span>
                    <span class="ui-dbc__model">
                      @if (view.agent.model) {
                        <span
                          class="ui-dbc__model-text"
                          dir="auto"
                          [attr.title]="view.agent.model"
                          >{{ view.agent.model }}</span
                        >
                      }
                      @if (view.agent.rate !== undefined) {
                        <span class="ui-dbc__rate">{{ renderCost()(view.agent.rate) }}/min</span>
                      }
                    </span>
                  </span>
                  <span class="ui-dbc__load">
                    @if (view.price !== null) {
                      <span class="ui-dbc__price">+{{ renderCost()(view.price) }}</span>
                    }
                    @if (view.preview && view.previewUntil !== null) {
                      <span class="ui-dbc__tag" [attr.data-kind]="view.kind">
                        +{{ shortMinutes(view.preview.estimate) }} until
                        {{ clockLabel(view.previewUntil, clock()) }}
                      </span>
                    } @else {
                      <span class="ui-dbc__tag" [attr.data-kind]="view.kind">
                        {{
                          view.until !== null
                            ? "Busy until " + clockLabel(view.until, clock())
                            : "Free"
                        }}
                      </span>
                    }
                  </span>
                  <ul class="ui-dbc__queue" [attr.aria-label]="queueLabel(view.agent.name)">
                    @for (chip of view.shown; track chip.task.id) {
                      <li class="ui-dbc__chip-slot">
                        <button
                          type="button"
                          class="ui-dbc__chip"
                          [attr.data-chip-id]="chip.task.id"
                          [attr.data-dragging]="drag()?.taskId === chip.task.id ? '' : null"
                          [attr.data-running]="chip.running ? '' : null"
                          [attr.title]="chip.task.title + ' · ~' + chip.task.estimate + ' min'"
                          (pointerdown)="beginDrag($event, chip.task, 'queue')"
                          (keydown)="keys($event, chip.task)"
                        >
                          @if (chip.running) {
                            <svg
                              width="12"
                              height="12"
                              viewBox="0 0 12 12"
                              aria-hidden="true"
                              class="ui-dbc__spin"
                            >
                              <circle
                                cx="6"
                                cy="6"
                                r="4.6"
                                fill="none"
                                stroke="currentColor"
                                strokeOpacity="0.25"
                                strokeWidth="1.6"
                              ></circle>
                              <path
                                d="M6 1.4a4.6 4.6 0 0 1 4.6 4.6"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.6"
                                strokeLinecap="round"
                              ></path>
                            </svg>
                          } @else {
                            @if ((chip.task.tools ?? []).length > 0) {
                              <span class="ui-dbc__tools" aria-hidden="true">
                                @for (tool of chip.task.tools ?? []; track tool) {
                                  @if (hasMark(tool)) {
                                    <span class="ui-dbc__tool"><dz-dbc-mark [name]="tool" /></span>
                                  }
                                }
                              </span>
                            }
                          }
                          <span class="ui-dbc__chip-title" dir="auto">{{ chip.task.title }}</span>
                        </button>
                      </li>
                    }
                    @if (view.rest.length > 0) {
                      <li class="ui-dbc__chip-slot ui-dbc__more">
                        <button
                          type="button"
                          class="ui-dbc__chip ui-dbc__chip--more"
                          [attr.title]="view.rest.length + ' more'"
                        >
                          +{{ view.rest.length }}
                        </button>
                        <span class="ui-dbc__tip" role="tooltip">
                          <ul class="ui-dbc__tip-list">
                            @for (task of view.rest; track task.id) {
                              <li>
                                <span class="ui-dbc__tip-title">{{ task.title }}</span>
                                <span class="ui-dbc__tip-min">~{{ task.estimate }} min</span>
                              </li>
                            }
                          </ul>
                        </span>
                      </li>
                    }
                  </ul>
                </li>
              }
            </ul>
          </section>
        </div>
      </div>
      <span class="ui-dbc__sr" [id]="howId">
        Drag onto an agent, or press Enter, choose with the arrow keys and press Enter again. Number
        keys hand it over at once.
      </span>
      <span class="ui-dbc__sr" aria-live="polite">{{ log() }}</span>
      @if (ghostTask(); as task) {
        <div class="ui-dbc__ghost" [attr.style]="ghostStyle()" aria-hidden="true">
          <dz-dbc-task-parts [task]="task" />
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DelegateBoard implements OnDestroy {
  readonly agents = input<DelegateAgent[]>([]);
  readonly tasks = input<DelegateTask[]>([]);
  readonly onAssign = output<{ taskId: string; agentId: string | null }>();
  readonly mode = input<DelegateMode>();
  readonly defaultMode = input<DelegateMode>("manual");
  readonly onModeChange = output<DelegateMode>();
  readonly suggestion = input<DelegateSuggestion | null>(null);
  readonly now = input<number>();
  readonly renderCost = input<(amount: number) => string>(renderCostDefault);
  readonly title = input("Delegate");
  readonly className = input("");

  protected readonly LONG_TASKS = LONG_TASKS;
  private readonly uid = `dz-dbc-${nextId++}`;
  protected readonly pileId = `${this.uid}-pile`;
  protected readonly agentsId = `${this.uid}-agents`;
  protected readonly howId = `${this.uid}-how`;
  private readonly root = viewChild<ElementRef<HTMLDivElement>>("root");
  protected readonly rootClass = computed(() => cn("ui-dbc", this.className()));

  private readonly modeChange = useChange<DelegateMode>(
    () => this.mode(),
    () => this.defaultMode(),
    (next) => this.onModeChange.emit(next),
  );
  protected readonly modeValue = this.modeChange.value;

  protected readonly clock = useNow(
    () => this.now() === undefined,
    () => this.now(),
  );

  private readonly moved = signal<Record<string, string | null>>({});
  private readonly order = signal<string[]>([]);
  protected readonly picked = signal<string | null>(null);
  protected readonly target = signal(0);
  protected readonly drag = signal<DragState | null>(null);
  protected readonly over = signal<string | null>(null);
  protected readonly log = signal("");

  private grip: GripState | null = null;
  private removeDragListeners: (() => void) | null = null;

  private positions = new Map<string, DOMRect>();
  private dropRect: { id: string; rect: DOMRect } | null = null;
  private lastSignature: string | null = null;

  private readonly ownerOf = (task: DelegateTask): string | null => {
    const moved = this.moved();
    return task.id in moved ? (moved[task.id] ?? null) : (task.agentId ?? null);
  };

  /** Ownership only: previews and picks re-baseline positions without gliding. */
  private readonly signature = computed(() =>
    JSON.stringify(this.tasks().map((task) => [task.id, this.ownerOf(task)])),
  );

  protected readonly unassigned = computed(() =>
    this.tasks().filter((task) => this.ownerOf(task) === null),
  );

  protected readonly totalSpend = computed(() =>
    this.agents().reduce((sum, agent) => sum + this.spendOf(agent), 0),
  );

  protected readonly lifted = computed<DelegateTask | undefined>(() => {
    const drag = this.drag();
    if (drag) return this.byId(drag.taskId);
    const picked = this.picked();
    if (picked) return this.byId(picked);
    return this.byId(this.suggestion()?.taskId);
  });

  private readonly highlighted = computed<string | null>(() => {
    if (this.drag()) return this.over();
    if (this.picked()) return this.agents()[this.target()]?.id ?? null;
    return this.suggestion()?.agentId ?? null;
  });

  protected readonly ghostTask = computed<DelegateTask | undefined>(() => {
    const drag = this.drag();
    return drag ? this.byId(drag.taskId) : undefined;
  });

  protected readonly ghostStyle = computed(() => {
    const drag = this.drag();
    if (!drag) return "";
    return `left: ${drag.left}px; top: ${drag.top}px; width: ${drag.width}px;`;
  });

  private readonly autoTaskId = computed(() => this.unassigned()[0]?.id);

  private readonly autoAgentId = computed(() => {
    const agents = [...this.agents()];
    const load = (agent: DelegateAgent) =>
      this.queueOf(agent.id).length > 0 ? this.finishOf(agent) : this.clock();
    agents.sort((left, right) => load(left) - load(right));
    return agents[0]?.id;
  });

  protected readonly roster = computed<AgentView[]>(() => {
    const lifted = this.lifted();
    const highlighted = this.highlighted();
    const clock = this.clock();
    return this.agents().map((agent, position) => {
      const tasksOf = this.queueOf(agent.id);
      const shown = tasksOf
        .slice(0, SHOWN_CHIPS)
        .map<ChipView>((task, index) => ({ task, running: index === 0 }));
      const rest = tasksOf.slice(shown.length);
      const until = tasksOf.length > 0 ? this.finishOf(agent) : null;
      const isTarget = highlighted === agent.id;
      const preview = isTarget && lifted && lifted.agentId !== agent.id ? lifted : undefined;
      const previewUntil = preview ? this.finishOf(agent, preview) : null;
      const price = preview && agent.rate !== undefined ? agent.rate * preview.estimate : null;
      const kind = preview ? "preview" : until !== null ? "busy" : "free";
      return {
        agent,
        position,
        isTarget,
        preview,
        previewUntil,
        price,
        kind,
        until,
        shown,
        rest,
      };
    });
  });

  constructor() {
    effect((onCleanup) => {
      const mode = this.modeChange.value();
      const taskId = this.autoTaskId();
      const agentId = this.autoAgentId();
      if (mode !== "auto" || !taskId || !agentId || this.drag()) return;
      const delay = reducedMotion() ? 0 : 900;
      const timer = setTimeout(() => this.assign(taskId, agentId), delay);
      onCleanup(() => clearTimeout(timer));
    });

    // React and Solid record rects in a layout effect after the commit and glide the moved
    // tasks from their previous position; the Angular DOM rebuilds the node across piles.
    afterRenderEffect(() => {
      this.drag();
      this.picked();
      this.suggestion();
      this.glide();
    });
  }

  /** FLIP: measure after the render, animate from the position recorded by the previous render. */
  private glide(): void {
    const rootElement = this.root()?.nativeElement;
    if (!rootElement) return;
    const tracks = new Map<string, HTMLElement>();
    const measured = new Map<string, DOMRect>();
    for (const element of rootElement.querySelectorAll<HTMLElement>(
      "[data-task-id], [data-chip-id]",
    )) {
      const taskId = element.dataset["taskId"] ?? element.dataset["chipId"];
      if (!taskId) continue;
      const slot =
        element.closest<HTMLElement>(".ui-dbc__task-slot, .ui-dbc__chip-slot") ?? element;
      tracks.set(taskId, slot);
      measured.set(taskId, slot.getBoundingClientRect());
    }
    const signature = this.signature();
    const changed = this.lastSignature !== signature;
    this.lastSignature = signature;
    const origin = this.dropRect;
    this.dropRect = null;
    if (!changed) {
      this.positions = measured;
      return;
    }
    if (reducedMotion() || rootElement.closest('[data-motion="off"]')) {
      this.positions = measured;
      return;
    }
    const scale = rootElement.offsetWidth
      ? rootElement.getBoundingClientRect().width / rootElement.offsetWidth
      : 1;
    for (const [id, element] of tracks) {
      const from = origin?.id === id ? origin.rect : this.positions.get(id);
      const to = measured.get(id);
      if (!from || !to || typeof element.animate !== "function") continue;
      const dx = (from.left - to.left) / scale;
      const dy = (from.top - to.top) / scale;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      const resized = Math.abs(from.width - to.width) > 8 || Math.abs(from.height - to.height) > 4;
      element.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)`, opacity: resized ? 0.4 : 1, zIndex: 3 },
          { transform: "none", opacity: 1, zIndex: 3 },
        ],
        { duration: MOVE_MS, easing: EASE },
      );
    }
    this.positions = measured;
  }

  ngOnDestroy(): void {
    this.removeDragListeners?.();
  }

  /** The chunk sorts queues by hand-off order: the latest assignment lands last. */
  private orderOf(taskId: string): number {
    return this.order().indexOf(taskId);
  }

  protected queueOf(agentId: string): DelegateTask[] {
    return this.tasks()
      .filter((task) => this.ownerOf(task) === agentId)
      .sort((left, right) => this.orderOf(left.id) - this.orderOf(right.id));
  }

  private byId(taskId: string | null | undefined): DelegateTask | undefined {
    const task = taskId ? this.tasks().find((candidate) => candidate.id === taskId) : undefined;
    if (!task) return undefined;
    const moved = this.moved();
    if (!(task.id in moved)) return task;
    return { ...task, agentId: moved[task.id] ?? undefined };
  }

  /** Busy until: the running task's remaining minutes (or the first estimate) plus every queued one. */
  private finishOf(agent: DelegateAgent, extra?: DelegateTask): number {
    const queue = this.queueOf(agent.id);
    const lead = agent.current ?? queue[0]?.estimate ?? 0;
    const rest = queue.slice(1).reduce((sum, task) => sum + task.estimate, 0);
    return this.clock() + (lead + rest + (extra?.estimate ?? 0)) * MINUTE;
  }

  private spendOf(agent: DelegateAgent): number {
    const minutes = this.queueOf(agent.id).reduce((sum, task) => sum + task.estimate, 0);
    return (agent.rate ?? 0) * minutes;
  }

  protected assign(taskId: string, agentId: string | null): void {
    const task = this.byId(taskId);
    const agent = this.agents().find((candidate) => candidate.id === agentId);
    this.picked.set(null);
    this.drag.set(null);
    this.over.set(null);
    if (!task) return;
    const moved = this.moved();
    const owner = task.id in moved ? (moved[task.id] ?? null) : (task.agentId ?? null);
    if (owner === agentId) {
      this.dropRect = null;
      return;
    }
    this.order.update((previous) => [...previous.filter((id) => id !== taskId), taskId]);
    if (!hasListeners(this.onAssign)) {
      this.moved.update((previous) => ({ ...previous, [taskId]: agentId }));
    }
    const words = agent ? `${task.title} → ${agent.name}` : `${task.title} back to Unassigned`;
    this.log.set(words);
    announce(words);
    this.onAssign.emit({ taskId, agentId });
  }

  protected toggleMode(): void {
    const next: DelegateMode = this.modeChange.value() === "auto" ? "manual" : "auto";
    this.modeChange.set(next);
    announce(next === "auto" ? "Auto on. New tasks go to whoever is free first." : "Auto off.");
  }

  private step(delta: number): void {
    const count = this.agents().length;
    if (count === 0) return;
    this.target.update((previous) => (previous + delta + count) % count);
  }

  protected keys(event: KeyboardEvent, task: DelegateTask): void {
    if (event.key === "Escape") {
      if (this.picked() === null) return;
      this.picked.set(null);
      announce("Put back. Nothing was moved.");
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (this.picked() === task.id) {
        const agent = this.agents()[this.target()];
        if (agent) this.assign(task.id, agent.id);
      } else {
        this.picked.set(task.id);
        this.target.set(0);
        announce(`Picked up ${task.title}. Choose an agent and press Enter.`);
      }
      return;
    }
    if (this.picked()) {
      if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        event.preventDefault();
        this.step(1);
        return;
      }
      if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        event.preventDefault();
        this.step(-1);
        return;
      }
    }
    const digit = Number(event.key);
    if (Number.isInteger(digit) && digit >= 1 && digit <= this.agents().length) {
      const agent = this.agents()[digit - 1];
      if (agent) {
        event.preventDefault();
        this.assign(task.id, agent.id);
      }
    }
  }

  protected beginDrag(event: PointerEvent, task: DelegateTask, from: "pile" | "queue"): void {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const element = event.currentTarget as HTMLElement;
    const box = element.getBoundingClientRect();
    this.grip = {
      taskId: task.id,
      from,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - box.left,
      offsetY: event.clientY - box.top,
      width: box.width,
      moved: false,
    };

    const move = (moving: PointerEvent) => {
      const held = this.grip;
      if (!held) return;
      if (!held.moved) {
        if (Math.hypot(moving.clientX - held.startX, moving.clientY - held.startY) < 4) return;
        held.moved = true;
      }
      const frame = (
        this.root()?.nativeElement as HTMLElement | undefined
      )?.getBoundingClientRect();
      if (!frame) return;
      this.drag.set({
        taskId: held.taskId,
        from: held.from,
        left: moving.clientX - frame.left - held.offsetX,
        top: moving.clientY - frame.top - held.offsetY,
        width: held.width,
      });
      const agentId = agentUnder(moving.clientX, moving.clientY);
      this.over.set(agentId ?? (overPile(moving.clientX, moving.clientY) ? "pile" : null));
    };

    const end = (done: PointerEvent) => {
      cleanup();
      const held = this.grip;
      this.grip = null;
      if (!held?.moved) return;
      // The ghost is the hand-off's origin, so the arriving chip starts there.
      const ghost = (this.root()?.nativeElement as HTMLElement | undefined)?.querySelector(
        ".ui-dbc__ghost",
      );
      if (ghost) this.dropRect = { id: held.taskId, rect: ghost.getBoundingClientRect() };
      const agentId = agentUnder(done.clientX, done.clientY);
      const onPile = overPile(done.clientX, done.clientY);
      this.drag.set(null);
      this.over.set(null);
      if (agentId ?? onPile) this.assign(held.taskId, agentId);
      else this.dropRect = null;
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      this.removeDragListeners = null;
    };
    this.removeDragListeners = cleanup;

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  protected hasMark(name: string): boolean {
    return [
      "notion",
      "github",
      "slack",
      "figma",
      "hubspot",
      "crm",
      "stripe",
      "claude",
      "anthropic",
      "openai",
      "gpt",
      "gemini",
    ].includes(name.toLowerCase());
  }

  protected queueLabel(name: string): string {
    return `${name}'s queue`;
  }

  protected readonly shortMinutes = shortMinutes;
  protected readonly clockLabel = clockLabel;
  protected readonly EASE = EASE;
}
