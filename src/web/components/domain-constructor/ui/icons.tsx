import type { FC, ReactNode } from "react";

export type IconName =
    | "grip" | "expand" | "collapse" | "settings" | "eye" | "eyeOff"
    | "copy" | "trash" | "alert" | "join" | "sigma" | "check"
    | "arrowUp" | "arrowDown" | "chevronRight" | "external" | "link"
    | "folder" | "folderOpen" | "listView" | "treeView" | "dashboardView"
    | "formView" | "separator" | "plus" | "menu" | "home" | "indent" | "outdent" | "target";

const PATHS: Record<IconName, ReactNode> = {
    grip: (
        <g data-fill>
            <circle cx="9" cy="6" r="1.45" /><circle cx="15" cy="6" r="1.45" />
            <circle cx="9" cy="12" r="1.45" /><circle cx="15" cy="12" r="1.45" />
            <circle cx="9" cy="18" r="1.45" /><circle cx="15" cy="18" r="1.45" />
        </g>
    ),
    expand: <path d="M7 9.5 L12 14.5 L17 9.5" />,
    collapse: <path d="M7 14.5 L12 9.5 L17 14.5" />,
    settings: (
        <>
            <path d="M4 7 H20 M4 12 H20 M4 17 H20" />
            <circle cx="9" cy="7" r="2.3" data-solid />
            <circle cx="15.5" cy="12" r="2.3" data-solid />
            <circle cx="10.5" cy="17" r="2.3" data-solid />
        </>
    ),
    eye: (
        <>
            <path d="M2.6 12 C5.2 7.6 8.6 5.6 12 5.6 C15.4 5.6 18.8 7.6 21.4 12 C18.8 16.4 15.4 18.4 12 18.4 C8.6 18.4 5.2 16.4 2.6 12 Z" />
            <circle cx="12" cy="12" r="3.1" />
        </>
    ),
    eyeOff: (
        <>
            <path d="M4.2 8.4 C3.4 9.5 2.9 10.7 2.6 12 C5.2 16.4 8.6 18.4 12 18.4 C13.3 18.4 14.5 18.1 15.7 17.5" />
            <path d="M9.4 6.1 C10.2 5.7 11.1 5.6 12 5.6 C15.4 5.6 18.8 7.6 21.4 12 C20.7 13.2 19.9 14.3 19 15.2" />
            <path d="M9.9 9.9 A3.1 3.1 0 0 0 14.1 14.1" />
            <path d="M4 20 L20 4" />
        </>
    ),
    copy: (
        <>
            <rect x="8.5" y="7.5" width="12" height="12" rx="2.4" />
            <path d="M15.5 4.5 H6 A2.5 2.5 0 0 0 3.5 7 V16.5" />
        </>
    ),
    trash: (
        <>
            <path d="M4.5 7 H19.5" />
            <path d="M9.5 7 V5.2 A1.7 1.7 0 0 1 11.2 3.5 H12.8 A1.7 1.7 0 0 1 14.5 5.2 V7" />
            <path d="M6.6 7 L7.6 19.4 A1.7 1.7 0 0 0 9.3 21 H14.7 A1.7 1.7 0 0 0 16.4 19.4 L17.4 7" />
            <path d="M10.4 10.8 V17.4 M13.6 10.8 V17.4" />
        </>
    ),
    alert: (
        <>
            <path d="M12 3.8 L21.2 19.6 H2.8 Z" />
            <path d="M12 9.2 V13.8" />
            <circle cx="12" cy="16.9" r="1.05" data-fill />
        </>
    ),
    join: (
        <>
            <circle cx="5.4" cy="12" r="2.6" />
            <circle cx="18.6" cy="12" r="2.6" />
            <path d="M8 12 H15.4" /><path d="M13 9.6 L15.6 12 L13 14.4" />
        </>
    ),
    sigma: <path d="M7.2 5 H17 L11.4 12 L17 19 H7.2" />,
    check: <path d="M5 12.4 L10 17.4 L19 7.4" />,
    arrowUp: <><path d="M12 19.5 V5" /><path d="M6.6 10.4 L12 5 L17.4 10.4" /></>,
    arrowDown: <><path d="M12 4.5 V19" /><path d="M6.6 13.6 L12 19 L17.4 13.6" /></>,
    chevronRight: <path d="M9.5 7 L14.5 12 L9.5 17" />,
    external: (
        <>
            <path d="M14 4.8 H19.2 V10" /><path d="M19.2 4.8 L12.4 11.6" />
            <path d="M17.2 14.4 V17.8 A1.9 1.9 0 0 1 15.3 19.7 H6.2 A1.9 1.9 0 0 1 4.3 17.8 V8.7 A1.9 1.9 0 0 1 6.2 6.8 H9.6" />
        </>
    ),
    link: (
        <>
            <path d="M10.2 13.8 A3.6 3.6 0 0 0 15.5 13.8 L18.4 10.9 A3.7 3.7 0 0 0 13.2 5.7 L11.6 7.3" />
            <path d="M13.8 10.2 A3.6 3.6 0 0 0 8.5 10.2 L5.6 13.1 A3.7 3.7 0 0 0 10.8 18.3 L12.4 16.7" />
        </>
    ),
    folder: <path d="M3.6 7.4 A1.9 1.9 0 0 1 5.5 5.5 H9.4 L11.4 8 H18.5 A1.9 1.9 0 0 1 20.4 9.9 V17.6 A1.9 1.9 0 0 1 18.5 19.5 H5.5 A1.9 1.9 0 0 1 3.6 17.6 Z" />,
    folderOpen: (
        <>
            <path d="M3.6 7.4 A1.9 1.9 0 0 1 5.5 5.5 H9.4 L11.4 8 H18.5 A1.9 1.9 0 0 1 20.4 9.9 V11" />
            <path d="M3.6 11 H20.9 L18.9 18.2 A1.9 1.9 0 0 1 17.1 19.5 H5.5 A1.9 1.9 0 0 1 3.6 17.6 Z" />
        </>
    ),
    listView: (
        <>
            <rect x="3.6" y="5.4" width="16.8" height="13.2" rx="2" />
            <path d="M3.6 9.6 H20.4 M8.4 9.6 V18.6 M3.6 14 H20.4" />
        </>
    ),
    treeView: (
        <>
            <path d="M5 5.5 H10 M8 5.5 V18.5" />
            <path d="M8 10.5 H13 M8 15 H13 M8 18.5 H13" />
            <rect x="13" y="8.6" width="6.4" height="3.8" rx="1.2" />
            <rect x="13" y="13.1" width="6.4" height="3.8" rx="1.2" />
            <rect x="13" y="17.1" width="6.4" height="3.4" rx="1.2" />
        </>
    ),
    dashboardView: (
        <>
            <rect x="3.6" y="5.4" width="7.4" height="6.2" rx="1.6" />
            <rect x="13" y="5.4" width="7.4" height="9.4" rx="1.6" />
            <rect x="3.6" y="13.6" width="7.4" height="5" rx="1.6" />
            <rect x="13" y="16.8" width="7.4" height="1.8" rx="0.9" />
        </>
    ),
    formView: (
        <>
            <rect x="4.4" y="4.4" width="15.2" height="15.2" rx="2.2" />
            <path d="M7.6 9 H16.4 M7.6 12.4 H16.4 M7.6 15.8 H12.4" />
        </>
    ),
    separator: <><path d="M3.5 12 H20.5" /><circle cx="12" cy="12" r="1.5" data-fill /></>,
    plus: <path d="M12 5.5 V18.5 M5.5 12 H18.5" />,
    menu: <path d="M4 7 H20 M4 12 H20 M4 17 H14" />,
    home: <><path d="M4 10.6 L12 4.4 L20 10.6" /><path d="M6.2 9.4 V18.2 A1.4 1.4 0 0 0 7.6 19.6 H16.4 A1.4 1.4 0 0 0 17.8 18.2 V9.4" /></>,
    indent: <><path d="M4 6.5 H20 M11 12 H20 M4 17.5 H20" /><path d="M4.5 9.4 L7.6 12 L4.5 14.6" /></>,
    outdent: <><path d="M4 6.5 H20 M11 12 H20 M4 17.5 H20" /><path d="M7.6 9.4 L4.5 12 L7.6 14.6" /></>,
    target: <><circle cx="12" cy="12" r="7.4" /><circle cx="12" cy="12" r="2.6" /><path d="M12 2.6 V5 M12 19 V21.4 M2.6 12 H5 M19 12 H21.4" /></>,
};

export const Icon: FC<{ name: IconName; className?: string }> = ({ name, className }) => (
    <svg viewBox="0 0 24 24" className={["dc-ico", className].filter(Boolean).join(" ")} aria-hidden="true" focusable="false">
        {PATHS[name]}
    </svg>
);