import React from 'react';
import { useGraphStore } from '../../state/useGraphStore';
import { openFileInEditor } from '../../lib/open-file';
import { HoverTooltip } from '../common/HoverTooltip';
import { ContextMenu, ContextAction } from '../common/ContextMenu';
import { Toast } from '../common/Toast';
import { Snackbar } from '../common/Snackbar';
import {
    HelpModal,
    HotkeysModal,
    CommandPalette,
    ValidationModal,
    TopoSortModal,
    LearningPathModal,
    TourOverlay,
    EntityHierarchyModal,
    RulesModal,
    EntitiesCatalogModal,
    AttributeFinderModal,
    GenerateSchemaModal,
    GeneratedManifestModal,
    CheatsheetModal,
    HealthDashboardModal,
    DeletionSimulationModal,
    CreateDomainModal,
    DeleteDomainModal
} from '../modals';
import type { Command } from '../../lib/commands';
import { EntityMatrixModal } from '../modals/EntityMatrixModal';
import { LinkageFinderModal } from '../modals/LinkageFinderModal';
import { DataTypeCatalogModal } from '../modals/DataTypeCatalogModal';
import { ModelCleanupModal } from '../modals/ModelCleanupModal';
import { DataRulesMapModal } from '../modals/DataRulesMapModal';
import { DomainMatrixModal } from '../modals/DomainMatrixModal';
import { UiRulesAnalyzerModal } from '../modals/UiRulesAnalyzerModal';
import { RqlMapModal } from '../modals/RqlMapModal';
import { RqlSandboxModal } from '../modals/RqlSandboxModal';
import { ActionCatalogModal } from '../modals/ActionCatalogModal';
import { MixinMapModal } from '../modals/MixinMapModal';
import { HierarchyAnalyzerModal } from '../modals/HierarchyAnalyzerModal';
import { ModelDiffModal } from '../modals/ModelDiffModal';
import { ModelValidationModal } from '../modals/ModelValidationModal';
import { GlossaryModal } from '../modals/GlossaryModal';
import { EntityGraphModal } from '../modals/EntityGraphModal';
import { DomainSchemaModal } from '../modals/DomainSchemaModal';
import { LintModal } from '../modals/LintModal';
import { AttributeMatrixModal } from '../modals/AttributeMatrixModal';
import { MartinMetricsModal } from '../modals/MartinMetricsModal';
import { DomainCompareModal } from '../modals/DomainCompareModal';
import { PiiModal } from '../modals/PiiModal';
import { YamlViewerModal } from '../modals/editor/YamlViewerModal';
import { GenerateBatchModal } from '../modals/GenerateBatchModal';
import { WorkflowGraphModal } from '../modals/WorkflowGraphModal';
import { PublishPreviewModal } from '../modals/PublishPreviewModal';
import { Dialog } from '../common';
import { ViewGraphModal } from '../modals/ViewGraphModal';
import { YamlFulltextSearchModal } from '../modals/YamlFulltextSearchModal';
import { GeneratedPreviewModal } from '../modals/GeneratedPreviewModal';
import { ChangelogModal } from '../modals/ChangelogModal';
import { CacheDiff } from '../../../shared/types';
import { WhatsNewModal } from '../modals/WhatsNewModal';


export interface AppModalsProps {
    commands: Command[];
    entities: any[];
    allDomains: Array<{ id: string; domainId: string }>;
    visibleDomains: Array<{ id: string; domainId: string }>;
    bookmarkedDomains: Array<{ id: string; domainId: string }>;
    ruleViolations: any[];
    onStartTour: (path: any) => void;
    onContextAction: (action: ContextAction, nodeId: string) => void;
    remoteInfo: any;
    refreshCommand: string | null;
    toastVisible: boolean;
    onToastClose: () => void;
    showDontShowAgain?: boolean;
    dontShowCacheToast?: boolean;
    onDontShowCacheToastChange?: (checked: boolean) => void;
    cacheDiff: CacheDiff | null;
}

export function AppModals(props: AppModalsProps) {
    const helpOpen = useGraphStore((s) => s.helpOpen);
    const hotkeysOpen = useGraphStore((s) => s.hotkeysOpen);
    const contextMenu = useGraphStore((s) => s.contextMenu);
    const snackbar = useGraphStore((s) => s.snackbar);

    return (
        <>
            <HoverTooltip />

            <CommandPalette
                commands={props.commands}
                onOpenFile={(filePath, fqid) => openFileInEditor(filePath, fqid)}
            />

            <HelpModal
                open={helpOpen}
                onClose={() => useGraphStore.getState().setHelpOpen(false)}
            />
            <HotkeysModal
                open={hotkeysOpen}
                onClose={() => useGraphStore.getState().setHotkeysOpen(false)}
            />

            <ValidationModal
                allDomains={props.allDomains}
                visibleDomains={props.visibleDomains}
                bookmarkedDomains={props.bookmarkedDomains}
            />

            <TopoSortModal
                allDomains={props.allDomains}
                visibleDomains={props.visibleDomains}
                bookmarkedDomains={props.bookmarkedDomains}
            />

            <LearningPathModal
                visibleDomains={props.visibleDomains}
                bookmarkedDomains={props.bookmarkedDomains}
                onStartTour={props.onStartTour}
            />

            <TourOverlay />

            <EntityHierarchyModal entities={props.entities} />

            <RulesModal violations={props.ruleViolations} />

            <ContextMenu
                menu={contextMenu}
                onClose={() => useGraphStore.getState().setContextMenu(null)}
                onAction={props.onContextAction}
            />

            {props.toastVisible && props.remoteInfo?.fromCache && (
                <Toast
                    message={
                        '📦 Граф построен из <b>кэша</b>' +
                        (props.remoteInfo.fetchedAt
                            ? ' (от ' +
                            new Date(props.remoteInfo.fetchedAt).toLocaleString('ru-RU') +
                            ')'
                            : '') +
                        '. Данные могут быть устаревшими.'
                    }
                    actions={
                        props.refreshCommand ? [{ command: props.refreshCommand }] : []
                    }
                    duration={15000}
                    onClose={props.onToastClose}
                    dontShowAgain={
                        props.showDontShowAgain
                            ? {
                                checked: props.dontShowCacheToast || false,
                                onChange:
                                    props.onDontShowCacheToastChange || (() => { }),
                                label: 'Больше не показывать для этого сервера',
                            }
                            : undefined
                    }
                />
            )}

            <Snackbar snackbar={snackbar} />
            <EntityGraphModal />
            <ModelValidationModal />
            <GlossaryModal />
            <ModelDiffModal />
            <EntitiesCatalogModal />
            <AttributeFinderModal />
            <LinkageFinderModal />
            <DataTypeCatalogModal />
            <ModelCleanupModal />
            <DataRulesMapModal />
            <DomainMatrixModal />
            <UiRulesAnalyzerModal />
            <RqlMapModal />
            <RqlSandboxModal />
            <ActionCatalogModal />
            <MixinMapModal />
            <HierarchyAnalyzerModal />
            <EntityMatrixModal />
            <AttributeMatrixModal />
            <DomainSchemaModal />
            <LintModal />
            <MartinMetricsModal />
            <DomainCompareModal />
            <PiiModal />
            <YamlViewerModal />
            <GenerateSchemaModal />
            <GenerateBatchModal />
            <GeneratedManifestModal />
            <WorkflowGraphModal />
            <CheatsheetModal />
            <PublishPreviewModal />
            <HealthDashboardModal />
            <DeletionSimulationModal />
            <CreateDomainModal />
            <DeleteDomainModal />
            <ViewGraphModal />
            <YamlFulltextSearchModal />
            <GeneratedPreviewModal />
            <ChangelogModal />
            <Dialog />
            <WhatsNewModal diff={props.cacheDiff} server={props.remoteInfo?.server || null} />
        </>
    );
}