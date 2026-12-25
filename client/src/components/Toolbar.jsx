import React from 'react';
import { 
  ChevronLeft, 
  ChevronRight, 
  Search, 
  Plus, 
  Edit2, 
  Save, 
  Trash2, 
  Printer, 
  XSquare 
} from 'lucide-react';

const Toolbar = ({
  onPrev,
  onNext,
  onFind,
  onAdd,
  onEdit,
  onSave,
  onDelete,
  onPrint,
  onCancel,
  isEditMode = false, // Edit/Add mode
  hasPrev = true,
  hasNext = true,
  showPrint = true,
  showFind = true,
  showPrev = true,
  showNext = true,
  showAdd = true,
  showEdit = true,
  showSave = true,
  showCancel = true,
  showDelete = true,
  printDisabled = isEditMode
}) => {
  return (
    <div className="flex flex-wrap items-center gap-2 p-3 bg-slate-900 border border-slate-800 rounded-xl mb-6 shadow-lg no-print">
      {/* Navigation Controls */}
      {showPrev && (
        <button
          onClick={onPrev}
          disabled={!hasPrev}
          type="button"
          className="flex items-center space-x-1.5 px-3 py-2 text-sm font-semibold text-[#1a1208] hover:bg-[#eaddcd] rounded-lg disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Prev</span>
        </button>
      )}
      {showNext && (
        <button
          onClick={onNext}
          disabled={!hasNext}
          type="button"
          className="flex items-center space-x-1.5 px-3 py-2 text-sm font-semibold text-[#1a1208] hover:bg-[#eaddcd] rounded-lg disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <span>Next</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      )}

      {/* Primary Actions */}
      {showFind && (
        <button
          id="toolbar-find-button"
          onClick={onFind}
          type="button"
          className="flex items-center space-x-1.5 px-3.5 py-2 text-sm font-bold bg-white hover:bg-[#f5ede0] text-[#1a1208] border border-[#bfae9a] rounded-lg transition-colors cursor-pointer shadow-xs"
          title="Search / Find existing record"
        >
          <Search className="h-4 w-4" />
          <span>Find</span>
        </button>
      )}

      {showAdd && (
        <button
          id="toolbar-add-button"
          onClick={onAdd}
          disabled={isEditMode}
          type="button"
          className="flex items-center space-x-1.5 px-3 py-2 text-sm font-bold text-[#1a1208] hover:bg-[#eaddcd] rounded-lg disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Add</span>
        </button>
      )}

      {showEdit && (
        <button
          id="toolbar-edit-button"
          onClick={onEdit}
          disabled={isEditMode}
          type="button"
          className="flex items-center space-x-1.5 px-3 py-2 text-sm font-bold text-[#1a1208] bg-[#f5ede0] hover:bg-[#e3d5bf] border border-[#bfae9a] rounded-lg disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <Edit2 className="h-4 w-4" />
          <span>Edit</span>
        </button>
      )}

      {/* Edit Mode Actions */}
      {(showSave || showCancel) && (
        <div className="flex items-center border-l border-r border-slate-800 px-2 gap-2">
          {showSave && (
            <button
              id="toolbar-save-button"
              onClick={onSave}
              disabled={!isEditMode}
              type="button"
              className="flex items-center space-x-1.5 px-4 py-2 text-sm font-bold bg-primary-600 text-white hover:bg-primary-700 rounded-lg disabled:bg-[#eaddcd] disabled:text-[#6e5e4d] disabled:opacity-60 disabled:cursor-not-allowed transition-all shadow-md cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>Save</span>
            </button>
          )}

          {showCancel && (
            <button
              id="toolbar-cancel-button"
              onClick={onCancel}
              disabled={!isEditMode}
              type="button"
              className="flex items-center space-x-1.5 px-3 py-2 text-sm font-semibold text-[#1a1208] hover:bg-[#eaddcd] rounded-lg disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <XSquare className="h-4 w-4" />
              <span>Cancel</span>
            </button>
          )}
        </div>
      )}

      {/* Secondary Actions */}
      {showDelete && (
        <button
          id="toolbar-delete-button"
          onClick={onDelete}
          disabled={isEditMode}
          type="button"
          className="flex items-center space-x-1.5 px-3 py-2 text-sm font-bold bg-[#881337] hover:bg-[#70102d] text-white rounded-lg disabled:bg-[#fce7ea] disabled:text-[#881337] disabled:opacity-45 disabled:cursor-not-allowed transition-colors ml-auto cursor-pointer"
        >
          <Trash2 className="h-4 w-4" />
          <span>Delete</span>
        </button>
      )}

      {showPrint && (
        <button
          id="toolbar-print-button"
          onClick={onPrint}
          disabled={printDisabled}
          type="button"
          className="flex items-center space-x-1.5 px-3 py-2 text-sm font-bold text-[#1a1208] hover:bg-[#eaddcd] border border-[#bfae9a] rounded-lg disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <Printer className="h-4 w-4" />
          <span>Print</span>
        </button>
      )}
    </div>
  );
};

export default Toolbar;
