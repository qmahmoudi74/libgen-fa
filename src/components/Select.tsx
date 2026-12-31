"use client";

import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { Icon } from "./Icon";

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface SelectProps {
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  id?: string;
  size?: "sm" | "md";
  className?: string;
  disabled?: boolean;
  /** تعداد ستون‌های منوی بازشو (برای فهرست‌های بلند، بدون اسکرول داخلی) */
  columns?: 1 | 2 | 3 | 4;
  /** متن راهنما زیر منو نیست؛ فقط برای صفحه‌خوان */
  placeholder?: string;
}

/**
 * دراپ‌دان سفارشی دسترس‌پذیر: کیبورد کامل (Arrow/Home/End/Enter/Escape)،
 * آیکون تیک گزینهٔ فعال، انیمیشن باز شدن و پشتیبانی RTL/LTR.
 */
export function Select({
  value,
  options,
  onChange,
  ariaLabel,
  id,
  size = "md",
  className = "",
  disabled = false,
  columns = 1,
  placeholder = "انتخاب کن",
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const selected = options[selectedIndex];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    // اسکرول به گزینهٔ فعال هنگام باز شدن
    requestAnimationFrame(() => {
      listRef.current
        ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
        ?.scrollIntoView({ block: "nearest" });
    });
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, activeIndex]);

  function openMenu() {
    setActiveIndex(selectedIndex);
    setOpen(true);
  }

  function toggleOpen() {
    if (open) setOpen(false);
    else openMenu();
  }

  function commit(index: number) {
    const option = options[index];
    if (option) onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        openMenu();
      }
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(options.length - 1, index + columns));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(0, index - columns));
    } else if (columns > 1 && event.key === "ArrowRight") {
      // چیدمان RTL است: ستون اول سمت راست قرار دارد
      event.preventDefault();
      setActiveIndex((index) => Math.max(0, index - 1));
    } else if (columns > 1 && event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(options.length - 1, index + 1));
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      commit(activeIndex);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div
      ref={wrapperRef}
      className={`select-root ${className}`}
      data-size={size}
      data-open={open ? "true" : "false"}
    >
      <button
        ref={triggerRef}
        type="button"
        id={id}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        title={selected ? selected.label : placeholder}
        onClick={toggleOpen}
        onKeyDown={onKeyDown}
        className={`select-trigger ${size === "sm" ? "select-trigger-sm" : ""}`}
      >
        <span className="truncate">
          {selected ? selected.label : placeholder}
        </span>
        <Icon
          name="caretDown"
          size={size === "sm" ? 14 : 16}
          className="select-chevron"
          aria-hidden="true"
        />
      </button>
      {open && (
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          tabIndex={-1}
          className="select-menu"
          data-columns={columns > 1 ? columns : undefined}
        >
          {options.map((option, index) => {
            const isSelected = option.value === value;
            const isActive = index === activeIndex;
            return (
              <div key={option.value || "__empty"} role="none">
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-index={index}
                  title={option.label}
                  tabIndex={-1}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => commit(index)}
                  className={`select-option ${
                    isActive ? "select-option-active" : ""
                  } ${isSelected ? "select-option-selected" : ""}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{option.label}</span>
                    {option.hint && (
                      <span className="mt-0.5 block text-[10.5px] leading-5 muted">
                        {option.hint}
                      </span>
                    )}
                  </span>
                  {isSelected && (
                    <Icon
                      name="check"
                      size={14}
                      className="shrink-0 text-brand"
                    />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
