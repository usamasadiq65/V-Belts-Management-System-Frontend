'use client';

import { CSSProperties, Ref, useEffect, useMemo, useRef, useState } from 'react';
import { HiChevronDown } from 'react-icons/hi2';

type DropdownOption = {
    value: string;
    label: string;
    disabled?: boolean;
};

type CustomDropdownProps = {
    options: DropdownOption[];
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    disabled?: boolean;
    required?: boolean;
    name?: string;
    className?: string;
    style?: CSSProperties;
    menuMaxHeight?: number;
    searchable?: boolean;
    searchPlaceholder?: string;
    buttonRef?: Ref<HTMLButtonElement>;
};

export default function CustomDropdown({
    options,
    value,
    onChange,
    placeholder = 'Select option',
    disabled = false,
    required = false,
    name,
    className = 'form-select',
    style,
    menuMaxHeight = 240,
    searchable = false,
    searchPlaceholder = 'Search...',
    buttonRef,
}: CustomDropdownProps) {
    const [open, setOpen] = useState(false);
    const [highlightedIndex, setHighlightedIndex] = useState(-1);
    const [query, setQuery] = useState('');
    const containerRef = useRef<HTMLDivElement | null>(null);
    const searchRef = useRef<HTMLInputElement | null>(null);
    const optionRefs = useRef<Array<HTMLDivElement | null>>([]);

    const selected = useMemo(() => options.find((option) => option.value === value), [options, value]);

    const filteredOptions = useMemo(() => {
        if (!searchable) return options;
        const q = query.trim().toLowerCase();
        if (!q) return options;
        
        const matched = options.filter((option) => option.label.toLowerCase().includes(q));
        
        // Prioritize exact or start-of-word prefix matches first
        return [...matched].sort((a, b) => {
            const aLabel = a.label.toLowerCase();
            const bLabel = b.label.toLowerCase();
            
            const aStartsWith = aLabel.startsWith(q);
            const bStartsWith = bLabel.startsWith(q);
            
            if (aStartsWith && !bStartsWith) return -1;
            if (!aStartsWith && bStartsWith) return 1;
            
            // Secondary sort: original list order
            return aLabel.localeCompare(bLabel, undefined, { numeric: true });
        });
    }, [options, searchable, query]);

    const firstEnabledIndex = useMemo(() => filteredOptions.findIndex((option) => !option.disabled), [filteredOptions]);

    const selectedEnabledIndex = useMemo(
        () => filteredOptions.findIndex((option) => option.value === value && !option.disabled),
        [filteredOptions, value],
    );

    useEffect(() => {
        const onClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setOpen(false);
                setHighlightedIndex(-1);
                setQuery('');
            }
        };

        document.addEventListener('mousedown', onClickOutside);
        return () => document.removeEventListener('mousedown', onClickOutside);
    }, []);

    useEffect(() => {
        if (!open || highlightedIndex < 0) return;
        optionRefs.current[highlightedIndex]?.scrollIntoView({ block: 'nearest' });
    }, [open, highlightedIndex]);

    useEffect(() => {
        if (!open || !searchable) return;
        setTimeout(() => {
            searchRef.current?.focus();
        }, 0);
    }, [open, searchable]);

    useEffect(() => {
        if (!open) return;
        setHighlightedIndex(selectedEnabledIndex >= 0 ? selectedEnabledIndex : firstEnabledIndex);
    }, [open, selectedEnabledIndex, firstEnabledIndex]);

    const moveHighlight = (direction: 'up' | 'down') => {
        const enabledIndices = filteredOptions
            .map((option, index) => ({ option, index }))
            .filter(({ option }) => !option.disabled)
            .map(({ index }) => index);

        if (enabledIndices.length === 0) return;

        if (highlightedIndex < 0) {
            setHighlightedIndex(direction === 'down' ? enabledIndices[0] : enabledIndices[enabledIndices.length - 1]);
            return;
        }

        const currentPos = enabledIndices.indexOf(highlightedIndex);
        if (currentPos < 0) {
            setHighlightedIndex(enabledIndices[0]);
            return;
        }

        const nextPos = direction === 'down'
            ? Math.min(currentPos + 1, enabledIndices.length - 1)
            : Math.max(currentPos - 1, 0);

        setHighlightedIndex(enabledIndices[nextPos]);
    };

    const selectOption = (index: number) => {
        const option = filteredOptions[index];
        if (!option || option.disabled) return;
        onChange(option.value);
        setOpen(false);
        setHighlightedIndex(-1);
        setQuery('');
    };

    return (
        <div ref={containerRef} style={{ position: 'relative', ...style }}>
            <button
                type="button"
                className={className}
                ref={buttonRef}
                onClick={() => {
                    if (disabled) return;
                    setOpen((prev) => {
                        const next = !prev;
                        setHighlightedIndex(next ? (selectedEnabledIndex >= 0 ? selectedEnabledIndex : firstEnabledIndex) : -1);
                        if (!next) setQuery('');
                        return next;
                    });
                }}
                onKeyDown={(e) => {
                    if (disabled) return;

                    if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        if (!open) {
                            setOpen(true);
                            setHighlightedIndex(selectedEnabledIndex >= 0 ? selectedEnabledIndex : firstEnabledIndex);
                            return;
                        }
                        moveHighlight('down');
                        return;
                    }

                    if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        if (!open) {
                            setOpen(true);
                            setHighlightedIndex(selectedEnabledIndex >= 0 ? selectedEnabledIndex : firstEnabledIndex);
                            return;
                        }
                        moveHighlight('up');
                        return;
                    }

                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        if (!open) {
                            setOpen(true);
                            setHighlightedIndex(selectedEnabledIndex >= 0 ? selectedEnabledIndex : firstEnabledIndex);
                            return;
                        }
                        if (highlightedIndex >= 0) {
                            selectOption(highlightedIndex);
                        }
                        return;
                    }

                    if (e.key === 'Escape' && open) {
                        e.preventDefault();
                        setOpen(false);
                        setHighlightedIndex(-1);
                        setQuery('');
                    }
                }}
                disabled={disabled}
                style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    textAlign: 'left',
                    cursor: disabled ? 'not-allowed' : 'pointer',
                    opacity: disabled ? 0.7 : 1,
                }}
                aria-haspopup="listbox"
                aria-expanded={open}
            >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {selected?.label || placeholder}
                </span>
                <HiChevronDown style={{ opacity: 0.8, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.16s ease' }} />
            </button>

            {open && (
                <div
                    style={{
                        position: 'absolute',
                        top: 'calc(100% + 6px)',
                        left: 0,
                        width: '100%',
                        background: 'var(--color-bg-card)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-md)',
                        zIndex: 30,
                        boxShadow: 'var(--shadow-md)',
                        maxHeight: menuMaxHeight,
                        overflowY: 'auto',
                    }}
                    role="listbox"
                >
                    {searchable && (
                        <div style={{ padding: '8px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                            <input
                                ref={searchRef}
                                type="text"
                                className="form-input"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder={searchPlaceholder}
                                onKeyDown={(e) => {
                                    if (e.key === 'ArrowDown') {
                                        e.preventDefault();
                                        moveHighlight('down');
                                        return;
                                    }
                                    if (e.key === 'ArrowUp') {
                                        e.preventDefault();
                                        moveHighlight('up');
                                        return;
                                    }
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        if (highlightedIndex >= 0) selectOption(highlightedIndex);
                                        return;
                                    }
                                    if (e.key === 'Escape') {
                                        e.preventDefault();
                                        setOpen(false);
                                        setHighlightedIndex(-1);
                                        setQuery('');
                                    }
                                }}
                                style={{ width: '100%' }}
                            />
                        </div>
                    )}

                    {filteredOptions.length === 0 ? (
                        <div style={{ padding: '9px 12px', color: 'var(--color-text-secondary)', fontSize: 13 }}>
                            No options
                        </div>
                    ) : (
                        filteredOptions.map((option, index) => (
                            <div
                                key={`${option.value || '__empty__'}-${option.label || '__nolabel__'}-${index}`}
                                ref={(el) => {
                                    optionRefs.current[index] = el;
                                }}
                                onMouseDown={() => {
                                    selectOption(index);
                                }}
                                style={{
                                    padding: '8px 12px',
                                    cursor: option.disabled ? 'not-allowed' : 'pointer',
                                    fontSize: 13,
                                    borderBottom: '1px solid rgba(255,255,255,0.06)',
                                    background:
                                        highlightedIndex === index
                                            ? 'rgba(59,130,246,0.24)'
                                            : value === option.value
                                                ? 'rgba(59,130,246,0.2)'
                                                : 'transparent',
                                    color: option.disabled ? 'var(--color-text-secondary)' : 'var(--color-text-primary)',
                                }}
                                onMouseEnter={(e) => {
                                    if (option.disabled) return;
                                    setHighlightedIndex(index);
                                    e.currentTarget.style.background = 'rgba(59,130,246,0.24)';
                                }}
                                onMouseLeave={(e) => {
                                    if (highlightedIndex === index) {
                                        e.currentTarget.style.background = 'rgba(59,130,246,0.24)';
                                        return;
                                    }
                                    e.currentTarget.style.background = value === option.value ? 'rgba(59,130,246,0.2)' : 'transparent';
                                }}
                                role="option"
                                aria-selected={value === option.value}
                            >
                                {option.label}
                            </div>
                        ))
                    )}
                </div>
            )}

            {required && (
                <input
                    type="text"
                    name={name}
                    value={value}
                    onChange={() => {}}
                    required
                    tabIndex={-1}
                    aria-hidden="true"
                    style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', height: 0, width: 0 }}
                />
            )}
        </div>
    );
}
