import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { DecisionTree } from "@danzatsu/agent-ui-blocks-angular/decision-tree";
import type { Decision, DecisionChoice } from "@danzatsu/agent-ui-blocks-angular/decision-tree";

type DecisionChoose = (decision: Decision, choice: DecisionChoice) => string | void;
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

const ANSWERS: Record<string, string> = {
  aws: "On it – job stopped, snapshot saved. I'll restart it at 11 PM when traffic is low.",
};

const TYPE_TEXT = "Stop it, keep a snapshot, restart tonight";
const TYPE_START = 20.2;
const TYPE_STEP = 0.045;
const LOOP_MS = 30_000;
const RESUME_MS = 9_000;

let nextSparkleId = 0;

type Action = [number, (handle: DecisionTree) => void];

const BASE_ACTIONS: Action[] = [
  [3, (handle) => handle.hover(0)],
  [4, (handle) => handle.choose(0)],
  [5.4, (handle) => handle.hover(0)],
  [6.2, (handle) => handle.choose(0)],
  [9.8, (handle) => handle.peek(1)],
  [11.8, (handle) => handle.peek(null)],
  [12.4, (handle) => handle.hover(2)],
  [13, (handle) => handle.hover(0)],
  [13.8, (handle) => handle.choose(0)],
  [15.2, (handle) => handle.hover(0)],
  [16, (handle) => handle.choose(0)],
  [19.4, (handle) => handle.choose(3)],
  [22.4, (handle) => handle.send()],
];

const TYPING: Action[] = TYPE_TEXT.split("").map((_, at) => {
  const prefix = TYPE_TEXT.slice(0, at + 1);
  return [TYPE_START + at * TYPE_STEP, (handle) => handle.setOther(prefix)];
});

const ACTIONS: Action[] = [...BASE_ACTIONS, ...TYPING];

@Component({
  selector: "dz-page",
  imports: [DecisionTree, ModelMark],
  template: `
    <div (pointerdown)="stop($event)" (keydown)="stop($event)">
      @for (round of rounds(); track round) {
        <dz-decision-tree [decisions]="decisions()" [onChoose]="answer" />
      }
    </div>

    <ng-template #claudeMark><dz-model-mark vendor="claude" /></ng-template>
    <ng-template #openaiMark><dz-model-mark vendor="openai" /></ng-template>
    <ng-template #sparkle>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <defs>
          <linearGradient
            [attr.id]="sparkleId"
            x1="0"
            y1="24"
            x2="24"
            y2="0"
            gradientUnits="userSpaceOnUse"
          >
            <stop stop-color="#1C7DFF" />
            <stop offset="0.52" stop-color="#1C69FF" />
            <stop offset="1" stop-color="#B04DFF" />
          </linearGradient>
        </defs>
        <path
          [attr.fill]="'url(#' + sparkleId + ')'"
          d="M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81"
        />
      </svg>
    </ng-template>

    <ng-template #vercel>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-dctc-strong, var(--ui-dct-ink, #000))"
      >
        <path d="M24 22.525H0l12-21.05 12 21.05z" />
      </svg>
    </ng-template>

    <ng-template #slackGlyph>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="color: #0052CC">
        <path
          d="M12.008 9.597a5.623 5.623 0 1 1 0 11.245 5.623 5.623 0 0 1 0-11.245zM.154 8.717l3.02 3.574a.639.639 0 0 0 .913.068c4.885-4.379 10.97-4.379 15.84 0a.642.642 0 0 0 .916-.068l3.006-3.574a.646.646 0 0 0-.075-.906c-7.1-6.204-16.462-6.204-23.555 0a.65.65 0 0 0-.065.906z"
        />
      </svg>
    </ng-template>

    <ng-template #slack>
      <svg viewBox="0 0 49.883 49.877" fill="none" aria-hidden="true">
        <g transform="translate(0 0)">
          <path
            d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z"
            fill="#36C5F0"
          />
          <path
            d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z"
            fill="#36C5F0"
          />
        </g>
        <g transform="translate(26.28 0)">
          <path
            d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z"
            fill="#2EB67D"
          />
          <path
            d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z"
            fill="#2EB67D"
          />
        </g>
        <g transform="translate(0 26.28)">
          <path
            d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z"
            fill="#E01E5A"
          />
          <path
            d="M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z"
            fill="#E01E5A"
          />
        </g>
        <g transform="translate(26.28 26.28)">
          <path
            d="M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z"
            fill="#ECB22E"
          />
          <path
            d="M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z"
            fill="#ECB22E"
          />
        </g>
      </svg>
    </ng-template>

    <ng-template #github>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-dctc-strong, var(--ui-dct-ink, #181717))"
      >
        <path
          d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
        />
      </svg>
    </ng-template>

    <ng-template #split>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-dctc-strong, var(--ui-dct-ink, #000))"
      >
        <path
          d="M9.854 14.5 5 9.647.854 5.5A.5.5 0 0 0 0 5.854V8.44a.5.5 0 0 0 .146.353L5 13.647l.147.146L9.854 18.5l.146.147v-.049c.065.03.134.049.207.049h2.586a.5.5 0 0 0 .353-.854L9.854 14.5zm0-5-4-4a.487.487 0 0 0-.409-.144.515.515 0 0 0-.356.21.493.493 0 0 0-.089.288V8.44a.5.5 0 0 0 .147.353l9 9a.5.5 0 0 0 .853-.354v-2.585a.5.5 0 0 0-.146-.354l-5-5zm1-4a.5.5 0 0 0-.854.354V8.44a.5.5 0 0 0 .147.353l4 4a.5.5 0 0 0 .853-.354V9.854a.5.5 0 0 0-.146-.354l-4-4zm12.647 11.515a3.863 3.863 0 0 1-2.232-1.1l-4.708-4.707a.5.5 0 0 0-.854.354v6.585a.5.5 0 0 0 .5.5H23.5a.5.5 0 0 0 .5-.5v-.6c0-.276-.225-.497-.499-.532zm-5.394.032a.8.8 0 1 1 0-1.6.8.8 0 0 1 0 1.6zM.854 15.5a.5.5 0 0 0-.854.354v2.293a.5.5 0 0 0 .5.5h2.293c.222 0 .39-.135.462-.309a.493.493 0 0 0-.109-.545L.854 15.501zM5 14.647.854 10.5a.5.5 0 0 0-.854.353v2.586a.5.5 0 0 0 .146.353L4.854 18.5l.146.147h2.793a.5.5 0 0 0 .353-.854L5 14.647z"
        />
      </svg>
    </ng-template>

    <ng-template #aws>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-dctc-strong, var(--ui-dct-ink, #000))"
      >
        <path
          d="M13.91 2.505c-.873-1.448-2.972-1.448-3.844 0L6.904 7.92a15.478 15.478 0 0 1 8.53 12.811h-2.221A13.301 13.301 0 0 0 5.784 9.814l-2.926 5.06a7.65 7.65 0 0 1 4.435 5.848H2.194a.365.365 0 0 1-.298-.534l1.413-2.402a5.16 5.16 0 0 0-1.614-.913L.296 19.275a2.182 2.182 0 0 0 .812 2.999 2.24 2.24 0 0 0 1.086.288h6.983a9.322 9.322 0 0 0-3.845-8.318l1.11-1.922a11.47 11.47 0 0 1 4.95 10.24h5.915a17.242 17.242 0 0 0-7.885-15.28l2.244-3.845a.37.37 0 0 1 .504-.13c.255.14 9.75 16.708 9.928 16.9a.365.365 0 0 1-.327.543h-2.287c.029.612.029 1.223 0 1.831h2.297a2.206 2.206 0 0 0 1.922-3.31z"
        />
      </svg>
    </ng-template>

    <ng-template #awsWordmark>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-dctc-strong, var(--ui-dct-ink, #000))"
      >
        <path
          d="M6.763 10.036c0 .296.032.535.088.71.064.176.144.368.256.576.04.063.056.127.056.183 0 .08-.048.16-.152.24l-.503.335a.383.383 0 0 1-.208.072c-.08 0-.16-.04-.239-.112a2.47 2.47 0 0 1-.287-.375 6.18 6.18 0 0 1-.248-.471c-.622.734-1.405 1.101-2.347 1.101-.67 0-1.205-.191-1.596-.574-.391-.384-.59-.894-.59-1.533 0-.678.239-1.23.726-1.644.487-.415 1.133-.623 1.955-.623.272 0 .551.024.846.064.296.04.6.104.918.176v-.583c0-.607-.127-1.03-.375-1.277-.255-.248-.686-.367-1.3-.367-.28 0-.568.031-.863.103-.295.072-.583.16-.862.272a2.287 2.287 0 0 1-.28.104.488.488 0 0 1-.127.023c-.112 0-.168-.08-.168-.247v-.391c0-.128.016-.224.056-.28a.597.597 0 0 1 .224-.167c.279-.144.614-.264 1.005-.36a4.84 4.84 0 0 1 1.246-.151c.95 0 1.644.216 2.091.647.439.43.662 1.085.662 1.963v2.586zm-3.24 1.214c.263 0 .534-.048.822-.144.287-.096.543-.271.758-.51.128-.152.224-.32.272-.512.047-.191.08-.423.08-.694v-.335a6.66 6.66 0 0 0-.735-.136 6.02 6.02 0 0 0-.75-.048c-.535 0-.926.104-1.19.32-.263.215-.39.518-.39.917 0 .375.095.655.295.846.191.2.47.296.838.296zm6.41.862c-.144 0-.24-.024-.304-.08-.064-.048-.12-.16-.168-.311L7.586 5.55a1.398 1.398 0 0 1-.072-.32c0-.128.064-.2.191-.2h.783c.151 0 .255.025.31.08.065.048.113.16.16.312l1.342 5.284 1.245-5.284c.04-.16.088-.264.151-.312a.549.549 0 0 1 .32-.08h.638c.152 0 .256.025.32.08.063.048.12.16.151.312l1.261 5.348 1.381-5.348c.048-.16.104-.264.16-.312a.52.52 0 0 1 .311-.08h.743c.127 0 .2.065.2.2 0 .04-.009.08-.017.128a1.137 1.137 0 0 1-.056.2l-1.923 6.17c-.048.16-.104.263-.168.311a.51.51 0 0 1-.303.08h-.687c-.151 0-.255-.024-.32-.08-.063-.056-.119-.16-.15-.32l-1.238-5.148-1.23 5.14c-.04.16-.087.264-.15.32-.065.056-.177.08-.32.08zm10.256.215c-.415 0-.83-.048-1.229-.143-.399-.096-.71-.2-.918-.32-.128-.071-.215-.151-.247-.223a.563.563 0 0 1-.048-.224v-.407c0-.167.064-.247.183-.247.048 0 .096.008.144.024.048.016.12.048.2.08.271.12.566.215.878.279.319.064.63.096.95.096.502 0 .894-.088 1.165-.264a.86.86 0 0 0 .415-.758.777.777 0 0 0-.215-.559c-.144-.151-.416-.287-.807-.415l-1.157-.36c-.583-.183-1.014-.454-1.277-.813a1.902 1.902 0 0 1-.4-1.158c0-.335.073-.63.216-.886.144-.255.335-.479.575-.654.24-.184.51-.32.83-.415.32-.096.655-.136 1.006-.136.175 0 .359.008.535.032.183.024.35.056.518.088.16.04.312.08.455.127.144.048.256.096.336.144a.69.69 0 0 1 .24.2.43.43 0 0 1 .071.263v.375c0 .168-.064.256-.184.256a.83.83 0 0 1-.303-.096 3.652 3.652 0 0 0-1.532-.311c-.455 0-.815.071-1.062.223-.248.152-.375.383-.375.71 0 .224.08.416.24.567.159.152.454.304.877.44l1.134.358c.574.184.99.44 1.237.767.247.327.367.702.367 1.117 0 .343-.072.655-.207.926-.144.272-.336.511-.583.703-.248.2-.543.343-.886.447-.36.111-.734.167-1.142.167zM21.698 16.207c-2.626 1.94-6.442 2.969-9.722 2.969-4.598 0-8.74-1.7-11.87-4.526-.247-.223-.024-.527.272-.351 3.384 1.963 7.559 3.153 11.877 3.153 2.914 0 6.114-.607 9.06-1.852.439-.2.814.287.383.607zM22.792 14.961c-.336-.43-2.22-.207-3.074-.103-.255.032-.295-.192-.063-.36 1.5-1.053 3.967-.75 4.254-.399.287.36-.08 2.826-1.485 4.007-.215.184-.423.088-.327-.151.32-.79 1.03-2.57.695-2.994z"
        />
      </svg>
    </ng-template>

    <ng-template #salesforce>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="color: #00A1E0">
        <path
          d="M10.006 5.415a4.195 4.195 0 013.045-1.306c1.56 0 2.954.9 3.69 2.205.63-.3 1.35-.45 2.1-.45 2.85 0 5.159 2.34 5.159 5.22s-2.31 5.22-5.176 5.22c-.345 0-.69-.044-1.02-.104a3.75 3.75 0 01-3.3 1.95c-.6 0-1.155-.15-1.65-.375A4.314 4.314 0 018.88 20.4a4.302 4.302 0 01-4.05-2.82c-.27.062-.54.076-.825.076-2.204 0-4.005-1.8-4.005-4.05 0-1.5.811-2.805 2.01-3.51-.255-.57-.39-1.2-.39-1.846 0-2.58 2.1-4.65 4.65-4.65 1.53 0 2.85.705 3.72 1.8"
        />
      </svg>
    </ng-template>

    <ng-template #stripe>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect width="24" height="24" rx="6" fill="#635BFF" />
        <path
          fill="#fff"
          transform="translate(5 5) scale(0.5833)"
          d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"
        />
      </svg>
    </ng-template>

    <ng-template #datadog>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="color: #632CA6">
        <path
          d="M19.57 17.04l-1.997-1.316-1.665 2.782-1.937-.567-1.706 2.604.087.82 9.274-1.71-.538-5.794zm-8.649-2.498l1.488-.204c.241.108.409.15.697.223.45.117.97.23 1.741-.16.18-.088.553-.43.704-.625l6.096-1.106.622 7.527-10.444 1.882zm11.325-2.712l-.602.115L20.488 0 .789 2.285l2.427 19.693 2.306-.334c-.184-.263-.471-.581-.96-.989-.68-.564-.44-1.522-.039-2.127.53-1.022 3.26-2.322 3.106-3.956-.056-.594-.15-1.368-.702-1.898-.02.22.017.432.017.432s-.227-.289-.34-.683c-.112-.15-.2-.199-.319-.4-.085.233-.073.503-.073.503s-.186-.437-.216-.807c-.11.166-.137.48-.137.48s-.241-.69-.186-1.062c-.11-.323-.436-.965-.343-2.424.6.421 1.924.321 2.44-.439.171-.251.288-.939-.086-2.293-.24-.868-.835-2.16-1.066-2.651l-.028.02c.122.395.374 1.223.47 1.625.293 1.218.372 1.642.234 2.204-.116.488-.397.808-1.107 1.165-.71.358-1.653-.514-1.713-.562-.69-.55-1.224-1.447-1.284-1.883-.062-.477.275-.763.445-1.153-.243.07-.514.192-.514.192s.323-.334.722-.624c.165-.109.262-.178.436-.323a9.762 9.762 0 0 0-.456.003s.42-.227.855-.392c-.318-.014-.623-.003-.623-.003s.937-.419 1.678-.727c.509-.208 1.006-.147 1.286.257.367.53.752.817 1.569.996.501-.223.653-.337 1.284-.509.554-.61.99-.688.99-.688s-.216.198-.274.51c.314-.249.66-.455.66-.455s-.134.164-.259.426l.03.043c.366-.22.797-.394.797-.394s-.123.156-.268.358c.277-.002.838.012 1.056.037 1.285.028 1.552-1.374 2.045-1.55.618-.22.894-.353 1.947.68.903.888 1.609 2.477 1.259 2.833-.294.295-.874-.115-1.516-.916a3.466 3.466 0 0 1-.716-1.562 1.533 1.533 0 0 0-.497-.85s.23.51.23.96c0 .246.03 1.165.424 1.68-.039.076-.057.374-.1.43-.458-.554-1.443-.95-1.604-1.067.544.445 1.793 1.468 2.273 2.449.453.927.186 1.777.416 1.997.065.063.976 1.197 1.15 1.767.306.994.019 2.038-.381 2.685l-1.117.174c-.163-.045-.273-.068-.42-.153.08-.143.241-.5.243-.572l-.063-.111c-.348.492-.93.97-1.414 1.245-.633.359-1.363.304-1.838.156-1.348-.415-2.623-1.327-2.93-1.566 0 0-.01.191.048.234.34.383 1.119 1.077 1.872 1.56l-1.605.177.759 5.908c-.337.048-.39.071-.757.124-.325-1.147-.946-1.895-1.624-2.332-.599-.384-1.424-.47-2.214-.314l-.05.059a2.851 2.851 0 0 1 1.863.444c.654.413 1.181 1.481 1.375 2.124.248.822.42 1.7-.248 2.632-.476.662-1.864 1.028-2.986.237.3.481.705.876 1.25.95.809.11 1.577-.03 2.106-.574.452-.464.69-1.434.628-2.456l.714-.104.258 1.834 11.827-1.424zM15.05 6.848c-.034.075-.085.125-.007.37l.004.014.013.032.032.073c.14.287.295.558.552.696.067-.011.136-.019.207-.023.242-.01.395.028.492.08.009-.048.01-.119.005-.222-.018-.364.072-.982-.626-1.308-.264-.122-.634-.084-.757.068a.302.302 0 0 1 .058.013c.186.066.06.13.027.207m1.958 3.392c-.092-.05-.52-.03-.821.005-.574.068-1.193.267-1.328.372-.247.191-.135.523.047.66.511.382.96.638 1.432.575.29-.038.546-.497.728-.914.124-.288.124-.598-.058-.698m-5.077-2.942c.162-.154-.805-.355-1.556.156-.554.378-.571 1.187-.041 1.646.053.046.096.078.137.104a4.77 4.77 0 0 1 1.396-.412c.113-.125.243-.345.21-.745-.044-.542-.455-.456-.146-.749"
        />
      </svg>
    </ng-template>

    <ng-template #green>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="color: #06AC38">
        <path
          d="M16.965 1.18C15.085.164 13.769 0 10.683 0H3.73v14.55h6.926c2.743 0 4.8-.164 6.61-1.37 1.975-1.303 3.004-3.484 3.004-6.007 0-2.716-1.262-4.896-3.305-5.994zm-5.5 10.326h-4.21V3.113l3.977-.027c3.62-.028 5.43 1.234 5.43 4.128 0 3.113-2.248 4.292-5.197 4.292zM3.73 17.61h3.525V24H3.73Z"
        />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  protected readonly sparkleId = `dz-sparkle-${nextSparkleId++}`;

  private readonly claudeMark = viewChild<TemplateRef<unknown>>("claudeMark");
  private readonly openaiMark = viewChild<TemplateRef<unknown>>("openaiMark");
  private readonly sparkle = viewChild<TemplateRef<unknown>>("sparkle");
  private readonly vercel = viewChild<TemplateRef<unknown>>("vercel");
  private readonly slackGlyph = viewChild<TemplateRef<unknown>>("slackGlyph");
  private readonly slack = viewChild<TemplateRef<unknown>>("slack");
  private readonly github = viewChild<TemplateRef<unknown>>("github");
  private readonly split = viewChild<TemplateRef<unknown>>("split");
  private readonly aws = viewChild<TemplateRef<unknown>>("aws");
  private readonly awsWordmark = viewChild<TemplateRef<unknown>>("awsWordmark");
  private readonly salesforce = viewChild<TemplateRef<unknown>>("salesforce");
  private readonly stripe = viewChild<TemplateRef<unknown>>("stripe");
  private readonly datadog = viewChild<TemplateRef<unknown>>("datadog");
  private readonly green = viewChild<TemplateRef<unknown>>("green");
  private readonly tree = viewChild(DecisionTree);

  private readonly round = signal(0);
  private readonly paused = signal(false);
  private resume: number | null = null;

  protected readonly rounds = computed(() => [this.round()]);
  protected readonly answer: DecisionChoose = (decision, choice: DecisionChoice) => {
    if ("other" in choice) return ANSWERS[decision.id];
    return undefined;
  };

  protected readonly decisions = computed<Decision[]>(() => {
    const claude = this.claudeMark();
    const openai = this.openaiMark();
    const sparkle = this.sparkle();
    return [
      {
        id: "deploy",
        question: "Checkout errors jumped to 18% after deploy #482 – what should I do?",
        context: "2,140 errors in 12 minutes · about $3.2k in orders an hour at risk.",
        agent: "Incident agent",
        model: "Claude Opus 5.5",
        icon: claude,
        risk: "high",
        options: [
          {
            label: "Roll back to #481",
            icon: this.vercel(),
            pick: true,
            next: {
              question: "Tell customers about it?",
              options: [
                {
                  label: "Post on the status page",
                  icon: this.slackGlyph(),
                  pick: true,
                  effects: ["Public · updates every 15 min"],
                  apps: [this.slackGlyph(), this.slack()],
                },
                {
                  label: "Only tell the team",
                  icon: this.slack(),
                  effects: ["#incidents only · nothing public"],
                  apps: [this.slack()],
                },
              ],
            },
          },
          {
            label: "Ship a hotfix",
            icon: this.github(),
            next: {
              question: "Wait for the test run?",
              options: [
                {
                  label: "Ship right away",
                  effects: [
                    [
                      {
                        text: "Skips 1,284 tests",
                        note: "The last hotfix that skipped the tests broke refunds for two hours.",
                        source: "GitHub · PR #455",
                      },
                    ],
                  ],
                  apps: [this.github(), this.vercel()],
                },
                {
                  label: "After the tests",
                  effects: ["14 min · errors keep coming"],
                  apps: [this.github()],
                },
              ],
            },
          },
          {
            label: "Turn the flag off",
            icon: this.split(),
            effects: ["New checkout off for 30%", "The old one takes over"],
            apps: [this.split(), this.aws()],
          },
        ],
      },
      {
        id: "renewal",
        question: "Acme wants 25% off their $84k renewal or they'll switch – how should I respond?",
        context: "Renewal in 9 days · 212 seats · they asked twice on yesterday's call.",
        agent: "Sales agent",
        model: "GPT-6 Sol",
        icon: openai,
        risk: "medium",
        options: [
          {
            label: "Offer 15% instead",
            icon: this.salesforce(),
            pick: true,
            next: {
              question: "Tie it to a longer contract?",
              options: [
                {
                  label: "Only with 2 years",
                  pick: true,
                  effects: ["$71.4k a year until 2028"],
                  apps: [this.salesforce(), this.stripe()],
                },
                {
                  label: "For one year",
                  effects: ["$71.4k · renews at full price"],
                  apps: [this.salesforce()],
                },
              ],
            },
          },
          {
            label: "Ask the VP",
            icon: this.slack(),
            next: {
              question: "What should I send along?",
              options: [
                {
                  label: "The call notes",
                  effects: ["Summary of yesterday's call"],
                  apps: [this.slack(), this.salesforce()],
                },
                {
                  label: "Usage and margin",
                  effects: [
                    [
                      {
                        text: "Margin drops to 41%",
                        note: "Finance set a 45% floor for any discount above 20%.",
                        source: "Finance · discount policy",
                      },
                    ],
                  ],
                  apps: [this.slack(), this.stripe()],
                },
              ],
            },
          },
          {
            label: "Accept 25%",
            icon: this.stripe(),
            effects: [
              [
                {
                  text: "$63k a year · needs sign-off",
                  note: "Anything above 20% off needs the CRO's approval before the quote goes out.",
                  source: "Salesforce · approval rules",
                },
              ],
            ],
            apps: [this.salesforce(), this.stripe()],
          },
        ],
      },
      {
        id: "aws",
        question:
          "AWS spend jumped 340% overnight – a stuck export job costs $410 an hour. What should I do?",
        context: "The job export-nightly has retried 9,800 times since 2:14 AM.",
        agent: "Infra agent",
        model: "Gemini 3.8 Pro",
        icon: sparkle,
        risk: "high",
        options: [
          {
            label: "Stop the job",
            icon: this.awsWordmark(),
            pick: true,
            next: {
              question: "What about the half-done export?",
              options: [
                {
                  label: "Restart from checkpoint",
                  pick: true,
                  effects: ["Re-runs 3 of 8 hours · ~$40"],
                  apps: [this.awsWordmark(), this.datadog()],
                },
                {
                  label: "Write it off",
                  effects: [
                    [
                      {
                        text: "Yesterday's report stays empty",
                        note: "Finance pulls this report for Friday's board pack.",
                        source: "Reporting calendar",
                      },
                    ],
                  ],
                  apps: [this.awsWordmark()],
                },
              ],
            },
          },
          {
            label: "Set a spend limit",
            icon: this.awsWordmark(),
            next: {
              question: "How tight?",
              options: [
                {
                  label: "$50 an hour",
                  effects: [
                    [
                      {
                        text: "Throttles 4 other services",
                        note: "The API and the search index share this account's limit.",
                        source: "AWS · Budgets",
                      },
                    ],
                  ],
                  apps: [this.awsWordmark(), this.datadog()],
                },
                {
                  label: "$200 an hour",
                  effects: ["Only the export slows down"],
                  apps: [this.awsWordmark(), this.datadog()],
                },
              ],
            },
          },
          {
            label: "Page the on-call",
            icon: this.green(),
            effects: ["Wakes Maya, on call this week", "Costs run until she's in"],
            apps: [this.green(), this.slack()],
          },
        ],
      },
    ];
  });

  constructor() {
    effect((onCleanup) => {
      this.round();
      if (this.bare || this.paused()) return;
      const timers: number[] = [];
      for (const [at, run] of ACTIONS) {
        timers.push(
          window.setTimeout(() => {
            const handle = this.tree();
            if (handle) run(handle);
          }, at * 1000),
        );
      }
      timers.push(window.setTimeout(() => this.round.update((value) => value + 1), LOOP_MS));
      onCleanup(() => timers.forEach((timer) => window.clearTimeout(timer)));
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.resume !== null) window.clearTimeout(this.resume);
    });
  }

  protected stop(event: Event): void {
    if (!event.isTrusted || this.paused()) return;
    this.paused.set(true);
    if (this.resume !== null) window.clearTimeout(this.resume);
    this.resume = window.setTimeout(() => {
      this.resume = null;
      this.round.update((value) => value + 1);
      this.paused.set(false);
    }, RESUME_MS);
  }
}
