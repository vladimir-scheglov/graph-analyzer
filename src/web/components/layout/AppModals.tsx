import React from 'react';
import { useGraphStore } from '../../state/useGraphStore';
import { openFileInEditor } from '../../lib/open-file';
import { HoverTooltip } from '../common/HoverTooltip';
import { ContextMenu, ContextAction } from '../common/ContextMenu';
import { Toast } from '../common/Toast';
import { Snackbar } from '../common/Snackbar';
import { CommandPalette } from '../modals/CommandPalette';
import { TourOverlay } from '../modals/TourOverlay';
import type { Command } from '../../lib/commands';
import { Dialog } from '../common';
import { CacheDiff } from '../../../shared/types';
import { WhatsNewModal } from '../modals/WhatsNewModal';
import { gatedLazyModal } from './lazyModal';

// Контентные модалки грузятся отдельными чанками по флагу open (P10):
// стартовый бандл не тянет ~50 модалок (включая редактор и Monaco-провайдеры).
// CommandPalette/TourOverlay/Dialog/WhatsNewModal остаются статическими —
// они лёгкие и/или управляют глобальным поведением (хоткеи, авто-показ).
const HelpModal = gatedLazyModal(() => import('../modals/HelpModal').then(m => ({ default: m.HelpModal })), s => s.helpOpen);
const HotkeysModal = gatedLazyModal(() => import('../modals/HotkeysModal').then(m => ({ default: m.HotkeysModal })), s => s.hotkeysOpen);
const ValidationModal = gatedLazyModal(() => import('../modals/ValidationModal').then(m => ({ default: m.ValidationModal })), s => s.validationOpen);
const TopoSortModal = gatedLazyModal(() => import('../modals/TopoSortModal').then(m => ({ default: m.TopoSortModal })), s => s.topoOpen);
const LearningPathModal = gatedLazyModal(() => import('../modals/LearningPathModal').then(m => ({ default: m.LearningPathModal })), s => s.learningPathOpen);
const EntityHierarchyModal = gatedLazyModal(() => import('../modals/EntityHierarchyModal').then(m => ({ default: m.EntityHierarchyModal })), s => s.entityHierarchyOpen);
const RulesModal = gatedLazyModal(() => import('../modals/RulesModal').then(m => ({ default: m.RulesModal })), s => s.rulesOpen);
const EntitiesCatalogModal = gatedLazyModal(() => import('../modals/EntitiesCatalogModal').then(m => ({ default: m.EntitiesCatalogModal })), s => s.entityCatalogOpen);
const AttributeFinderModal = gatedLazyModal(() => import('../modals/AttributeFinderModal').then(m => ({ default: m.AttributeFinderModal })), s => s.attributeFinderOpen);
const GenerateSchemaModal = gatedLazyModal(() => import('../modals/GenerateSchemaModal').then(m => ({ default: m.GenerateSchemaModal })), s => s.generateSchemaOpen);
const GeneratedManifestModal = gatedLazyModal(() => import('../modals/GeneratedManifestModal').then(m => ({ default: m.GeneratedManifestModal })), s => s.sidecarOpen);
const CheatsheetModal = gatedLazyModal(() => import('../modals/CheatsheetModal').then(m => ({ default: m.CheatsheetModal })), s => s.cheatsheetOpen);
const HealthDashboardModal = gatedLazyModal(() => import('../modals/HealthDashboardModal').then(m => ({ default: m.HealthDashboardModal })), s => s.healthDashboardOpen);
const DeletionSimulationModal = gatedLazyModal(() => import('../modals/DeletionSimulationModal').then(m => ({ default: m.DeletionSimulationModal })), s => s.deletionSimulationOpen);
const CreateDomainModal = gatedLazyModal(() => import('../modals/CreateDomainModal').then(m => ({ default: m.CreateDomainModal })), s => s.createDomainOpen);
const DeleteDomainModal = gatedLazyModal(() => import('../modals/DeleteDomainModal').then(m => ({ default: m.DeleteDomainModal })), s => s.deleteDomainTarget != null);
const EntityMatrixModal = gatedLazyModal(() => import('../modals/EntityMatrixModal').then(m => ({ default: m.EntityMatrixModal })), s => s.entityMatrixOpen);
const LinkageFinderModal = gatedLazyModal(() => import('../modals/LinkageFinderModal').then(m => ({ default: m.LinkageFinderModal })), s => s.linkageFinderOpen);
const DataTypeCatalogModal = gatedLazyModal(() => import('../modals/DataTypeCatalogModal').then(m => ({ default: m.DataTypeCatalogModal })), s => s.dataTypeCatalogOpen);
const ModelCleanupModal = gatedLazyModal(() => import('../modals/ModelCleanupModal').then(m => ({ default: m.ModelCleanupModal })), s => s.modelCleanupOpen);
const DataRulesMapModal = gatedLazyModal(() => import('../modals/DataRulesMapModal').then(m => ({ default: m.DataRulesMapModal })), s => s.dataRulesMapOpen);
const DomainMatrixModal = gatedLazyModal(() => import('../modals/DomainMatrixModal').then(m => ({ default: m.DomainMatrixModal })), s => s.domainMatrixOpen);
const UiRulesAnalyzerModal = gatedLazyModal(() => import('../modals/UiRulesAnalyzerModal').then(m => ({ default: m.UiRulesAnalyzerModal })), s => s.uiRulesAnalyzerOpen);
const RqlMapModal = gatedLazyModal(() => import('../modals/RqlMapModal').then(m => ({ default: m.RqlMapModal })), s => s.rqlMapOpen);
const RqlSandboxModal = gatedLazyModal(() => import('../modals/RqlSandboxModal').then(m => ({ default: m.RqlSandboxModal })), s => s.rqlSandboxOpen);
const ActionCatalogModal = gatedLazyModal(() => import('../modals/ActionCatalogModal').then(m => ({ default: m.ActionCatalogModal })), s => s.actionCatalogOpen);
const ScenarioCatalogModal = gatedLazyModal(() => import('../modals/ScenarioCatalogModal').then(m => ({ default: m.ScenarioCatalogModal })), s => s.scenarioCatalogOpen);
const SecurityAuditModal = gatedLazyModal(() => import('../modals/SecurityAuditModal').then(m => ({ default: m.SecurityAuditModal })), s => s.securityAuditOpen);
const MixinMapModal = gatedLazyModal(() => import('../modals/MixinMapModal').then(m => ({ default: m.MixinMapModal })), s => s.mixinMapOpen);
const HierarchyAnalyzerModal = gatedLazyModal(() => import('../modals/HierarchyAnalyzerModal').then(m => ({ default: m.HierarchyAnalyzerModal })), s => s.hierarchyAnalyzerOpen);
const ModelDiffModal = gatedLazyModal(() => import('../modals/ModelDiffModal').then(m => ({ default: m.ModelDiffModal })), s => s.modelDiffOpen);
const ModelValidationModal = gatedLazyModal(() => import('../modals/ModelValidationModal').then(m => ({ default: m.ModelValidationModal })), s => s.modelValidationOpen);
const GlossaryModal = gatedLazyModal(() => import('../modals/GlossaryModal').then(m => ({ default: m.GlossaryModal })), s => s.glossaryOpen);
const EntityGraphModal = gatedLazyModal(() => import('../modals/EntityGraphModal').then(m => ({ default: m.EntityGraphModal })), s => s.entityGraphOpen);
const DomainSchemaModal = gatedLazyModal(() => import('../modals/DomainSchemaModal').then(m => ({ default: m.DomainSchemaModal })), s => s.domainSchemaOpen);
const LintModal = gatedLazyModal(() => import('../modals/LintModal').then(m => ({ default: m.LintModal })), s => s.lintOpen);
const AttributeMatrixModal = gatedLazyModal(() => import('../modals/AttributeMatrixModal').then(m => ({ default: m.AttributeMatrixModal })), s => s.attributeMatrixOpen);
const MartinMetricsModal = gatedLazyModal(() => import('../modals/MartinMetricsModal').then(m => ({ default: m.MartinMetricsModal })), s => s.martinOpen);
const DomainCompareModal = gatedLazyModal(() => import('../modals/DomainCompareModal').then(m => ({ default: m.DomainCompareModal })), s => s.domainCompareOpen);
const PiiModal = gatedLazyModal(() => import('../modals/PiiModal').then(m => ({ default: m.PiiModal })), s => s.piiOpen);
const YamlViewerModal = gatedLazyModal(() => import('../modals/editor/YamlViewerModal').then(m => ({ default: m.YamlViewerModal })), s => s.yamlViewerOpen);
const GenerateBatchModal = gatedLazyModal(() => import('../modals/GenerateBatchModal').then(m => ({ default: m.GenerateBatchModal })), s => s.generateBatchOpen);
const WorkflowGraphModal = gatedLazyModal(() => import('../modals/WorkflowGraphModal').then(m => ({ default: m.WorkflowGraphModal })), s => s.workflowGraphTarget != null);
const PublishPreviewModal = gatedLazyModal(() => import('../modals/PublishPreviewModal').then(m => ({ default: m.PublishPreviewModal })), s => s.publishPreviewOpen);
const ViewGraphModal = gatedLazyModal(() => import('../modals/ViewGraphModal').then(m => ({ default: m.ViewGraphModal })), s => s.viewGraphOpen);
const YamlFulltextSearchModal = gatedLazyModal(() => import('../modals/YamlFulltextSearchModal').then(m => ({ default: m.YamlFulltextSearchModal })), s => s.yamlFulltextSearchOpen);
const GeneratedPreviewModal = gatedLazyModal(() => import('../modals/GeneratedPreviewModal').then(m => ({ default: m.GeneratedPreviewModal })), s => s.generatedPreviewOpen);
const ChangelogModal = gatedLazyModal(() => import('../modals/ChangelogModal').then(m => ({ default: m.ChangelogModal })), s => s.changelogOpen);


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
            <ScenarioCatalogModal />
            <SecurityAuditModal />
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