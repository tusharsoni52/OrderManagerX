import React, { useState, useEffect, useRef, useCallback } from 'react';
import { uploadService } from '../services/uploadService';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const ACCEPTED_EXTENSIONS = ['.xlsx', '.xls', '.csv'];

const FILE_TYPE_MAP = {
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { label: 'Excel', kind: 'excel' },
    'application/vnd.ms-excel': { label: 'Excel', kind: 'excel' },
    'text/csv': { label: 'CSV', kind: 'csv' },
    'application/csv': { label: 'CSV', kind: 'csv' },
};

function resolveFileType(file) {
    if (FILE_TYPE_MAP[file.type]) return FILE_TYPE_MAP[file.type];
    const ext = '.' + file.name.split('.').pop().toLowerCase();
    if (ext === '.xlsx' || ext === '.xls') return { label: 'Excel', kind: 'excel' };
    if (ext === '.csv') return { label: 'CSV', kind: 'csv' };
    return null;
}

function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const ORDER_COLUMNS = [
    'Order Number',
    'Product ID',
    'Product Type',
    'Quantity',
    'Status',
    'Delivery Address',
    'Expected Delivery Date',
    'Tracking Number',
];

const STATUS_COLORS = {
    hold:      { bg: '#fef9c3', color: '#854d0e' },
    released:  { bg: '#dbeafe', color: '#1d4ed8' },
    confirmed: { bg: '#ede9fe', color: '#6d28d9' },
    shipped:   { bg: '#d1fae5', color: '#065f46' },
    cancelled: { bg: '#fee2e2', color: '#991b1b' },
};

function statusStyle(status) {
    const key = (status || '').toLowerCase();
    return STATUS_COLORS[key] || { bg: '#f1f5f9', color: '#475569' };
}

const FileUpload = () => {
    const fileInputRef = useRef(null);
    const [selectedFile, setSelectedFile] = useState(null);
    const [dragOver, setDragOver] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [progress, setProgress] = useState(0);
    const [status, setStatus] = useState(null);
    const [results, setResults] = useState(null);

    // Clear results when the user navigates away
    useEffect(() => () => { setResults(null); setStatus(null); }, []);

    const validateAndSet = (file) => {
        setStatus(null);
        setResults(null);

        const ftype = resolveFileType(file);

        if (!file.name.includes('.')) {
            setStatus({ type: 'error', message: 'Invalid File' });
            return;
        }

        if (!ftype) {
            setStatus({ type: 'error', message: 'Unsupported File. Only Excel (.xlsx, .xls) and CSV (.csv) files are allowed.' });
            return;
        }

        if (file.size > MAX_FILE_SIZE) {
            setStatus({ type: 'error', message: `File is too large (${formatBytes(file.size)}). Maximum allowed size is 10 MB.` });
            return;
        }

        setSelectedFile(file);
    };

    const handleFileInput = (e) => {
        const file = e.target.files[0];
        if (file) validateAndSet(file);
        e.target.value = '';
    };

    const handleDrop = useCallback((e) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files[0];
        if (file) validateAndSet(file);
    }, []);

    const handleDragOver = (e) => { e.preventDefault(); setDragOver(true); };
    const handleDragLeave = () => setDragOver(false);

    const handleUpload = async () => {
        if (!selectedFile || uploading) return;
        setUploading(true);
        setProgress(0);
        setStatus(null);
        setResults(null);

        try {
            const data = await uploadService.uploadFile(selectedFile, (pct) => setProgress(pct));
            setProgress(100);
            setStatus({
                type: 'success',
                message: `"${selectedFile.name}" processed — ${data.inserted} record(s) inserted, ${data.updated} record(s) updated.`,
            });
            setResults(data);
            setSelectedFile(null);
        } catch (err) {
            setStatus({ type: 'error', message: err.message || 'Upload failed. Please try again.' });
        } finally {
            setUploading(false);
        }
    };

    const clearFile = () => { setSelectedFile(null); setStatus(null); setResults(null); };

    const ftype = selectedFile ? resolveFileType(selectedFile) : null;

    return (
        <div className="upload-page-wrapper">
        <div className="upload-content">
                <div className="upload-page-title">
                    <h1>Import Data</h1>
                    <p>Upload an Excel or CSV file to import order data into the system</p>
                </div>

                {/* Drop Zone */}
                <div
                    className={`dropzone${dragOver ? ' drag-over' : ''}`}
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onClick={() => !uploading && fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && !uploading && fileInputRef.current?.click()}
                    aria-label="File drop zone - click or drag a file here"
                >
                    <span className="dropzone-icon">&#9729;&#65039;</span>
                    <h3>Drag &amp; Drop your file here</h3>
                    <p className="dropzone-sub">
                        or <span className="dropzone-browse">click to browse</span>
                    </p>
                    <span className="dropzone-hint">
                        .xlsx &nbsp;&middot;&nbsp; .xls &nbsp;&middot;&nbsp; .csv &nbsp;&nbsp;|&nbsp;&nbsp; Max 10 MB
                    </span>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept={ACCEPTED_EXTENSIONS.join(',')}
                        onChange={handleFileInput}
                        style={{ display: 'none' }}
                        tabIndex={-1}
                    />
                </div>

                {/* Selected File Preview */}
                {selectedFile && (
                    <div className="file-preview">
                        <div className={`file-preview-icon ${ftype?.kind === 'csv' ? 'csv' : 'excel'}`}>
                            {ftype?.kind === 'csv' ? 'CSV' : 'XLS'}
                        </div>
                        <div className="file-preview-info">
                            <div className="file-preview-name">{selectedFile.name}</div>
                            <div className="file-preview-meta">
                                {ftype?.label} &nbsp;&middot;&nbsp; {formatBytes(selectedFile.size)}
                            </div>
                        </div>
                        <button
                            className="file-preview-clear"
                            onClick={clearFile}
                            aria-label="Remove selected file"
                            title="Remove file"
                        >
                            &times;
                        </button>
                    </div>
                )}

                {/* Upload Progress */}
                {uploading && (
                    <div className="upload-progress-wrapper">
                        <div className="upload-progress-bar">
                            <div className="upload-progress-fill" style={{ width: `${progress}%` }} />
                        </div>
                        <div className="upload-progress-label">
                            <span>Processing...</span>
                            <span>{progress}%</span>
                        </div>
                    </div>
                )}

                {/* Status Message */}
                {status && (
                    <div className={`upload-status ${status.type}`}>
                        <span style={{ fontSize: '1.1rem', flexShrink: 0 }}>
                            {status.type === 'success' ? '\u2705' : '\u274C'}
                        </span>
                        {status.message}
                    </div>
                )}

                {/* Upload Button */}
                <button
                    className="upload-action-btn"
                    onClick={handleUpload}
                    disabled={!selectedFile || uploading}
                >
                    {uploading ? (
                        <>
                            <span
                                className="spinner-small"
                                style={{ borderColor: 'rgba(255,255,255,0.35)', borderTopColor: '#fff' }}
                            />
                            Processing...
                        </>
                    ) : (
                        'Upload File'
                    )}
                </button>

        </div>{/* end upload-content */}

                {/* Results Table */}
                {results && results.rows && results.rows.length > 0 && (
                    <div className="ob-results">
                        <div className="ob-results-header">
                            <h3>Import Results</h3>
                            <div className="ob-results-badges">
                                <span className="ob-badge ob-badge-inserted">+ {results.inserted} Inserted</span>
                                <span className="ob-badge ob-badge-updated">&#8593; {results.updated} Updated</span>
                                {results.skipped > 0 && (
                                    <span className="ob-badge ob-badge-skipped">- {results.skipped} Skipped</span>
                                )}
                                <span className="ob-badge ob-badge-total">&Sigma; {results.total} Total</span>
                            </div>
                        </div>

                        <div className="ob-table-wrapper">
                            <table className="ob-table">
                                <thead>
                                    <tr>
                                        {ORDER_COLUMNS.map((col) => (
                                            <th key={col}>{col}</th>
                                        ))}
                                        <th>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {results.rows.map((row, i) => {
                                        const { bg, color } = statusStyle(row['Status']);
                                        return (
                                            <tr key={i}>
                                                {ORDER_COLUMNS.map((col) => (
                                                    <td key={col}>
                                                        {col === 'Status' ? (
                                                            <span
                                                                className="ob-status-pill"
                                                                style={{ background: bg, color }}
                                                            >
                                                                {row[col] || '-'}
                                                            </span>
                                                        ) : (
                                                            String(row[col] ?? '-') || '-'
                                                        )}
                                                    </td>
                                                ))}
                                                <td>
                                                    <span
                                                        className={`ob-action-pill ${
                                                            row._action === 'Inserted'
                                                                ? 'ob-action-inserted'
                                                                : 'ob-action-updated'
                                                        }`}
                                                    >
                                                        {row._action}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Supported Format Cards — back inside the narrow content area */}
                {!results && (
                <div className="upload-content" style={{ paddingTop: 0 }}>
                    <div className="upload-format-info">
                        <div className="format-card">
                            <span className="format-card-icon">&#128202;</span>
                            <div className="format-card-info">
                                <h4>Excel Workbook</h4>
                                <p>.xlsx or .xls spreadsheet files from Microsoft Excel</p>
                            </div>
                        </div>
                        <div className="format-card">
                            <span className="format-card-icon">&#128203;</span>
                            <div className="format-card-info">
                                <h4>CSV File</h4>
                                <p>Comma-separated values — compatible with any system</p>
                            </div>
                        </div>
                    </div>
                </div>
                )}
        </div>
    );
};

export default FileUpload;