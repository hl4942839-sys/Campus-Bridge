(function () {
  const root = document.documentElement;
  const storedTheme = localStorage.getItem("campusBridgeTheme");
  if (storedTheme) {
    root.setAttribute("data-theme", storedTheme);
  }

  document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
    const syncIcon = () => {
      const icon = button.querySelector(".bi");
      if (!icon) return;
      const isDark = root.getAttribute("data-theme") === "dark";
      icon.className = `bi ${isDark ? "bi-sun" : "bi-moon-stars"}`;
    };
    syncIcon();
    button.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      localStorage.setItem("campusBridgeTheme", next);
      syncIcon();
    });
  });

  document.querySelectorAll(".modal").forEach((modal) => {
    if (modal.parentElement !== document.body) {
      document.body.appendChild(modal);
    }
  });

  document.querySelectorAll("input[type='file'][data-preview-target]").forEach((input) => {
    input.addEventListener("change", () => {
      const target = document.querySelector(input.dataset.previewTarget);
      if (!target) return;
      target.replaceChildren();
      const maxFiles = Number(input.dataset.maxFiles || input.files.length || 1);
      const files = Array.from(input.files || []);
      if (files.length > maxFiles) {
        input.value = "";
        const error = document.createElement("div");
        error.className = "form-error";
        error.textContent = `最多只能选择 ${maxFiles} 张图片。`;
        target.replaceChildren(error);
        return;
      }
      files.forEach((file) => {
        if (!file.type.startsWith("image/")) return;
        const reader = new FileReader();
        reader.onload = (event) => {
          const img = document.createElement("img");
          img.src = event.target.result;
          img.alt = "图片预览";
          target.appendChild(img);
        };
        reader.readAsDataURL(file);
      });
    });
  });

  const messageList = document.querySelector("[data-message-list]");
  if (messageList) {
    const scrollMessagesToBottom = () => {
      messageList.scrollTop = messageList.scrollHeight;
    };
    if ("scrollRestoration" in history) {
      history.scrollRestoration = "manual";
    }
    window.requestAnimationFrame(scrollMessagesToBottom);
    window.setTimeout(scrollMessagesToBottom, 80);
    window.addEventListener("load", scrollMessagesToBottom);
    messageList.querySelectorAll("img").forEach((image) => {
      if (!image.complete) image.addEventListener("load", scrollMessagesToBottom, { once: true });
    });
    const chatInput = document.querySelector(".chat-input");
    if (chatInput) {
      chatInput.addEventListener("submit", () => {
        sessionStorage.setItem("campusBridgeChatStickBottom", "1");
      });
    }
    if (sessionStorage.getItem("campusBridgeChatStickBottom") === "1") {
      sessionStorage.removeItem("campusBridgeChatStickBottom");
      window.setTimeout(scrollMessagesToBottom, 160);
    }
  }

  let activeReplyCommentId = null;
  const closeInlineReply = (form) => {
    if (!form) return;
    form.classList.add("d-none");
    form.classList.remove("is-open");
    const textarea = form.querySelector("textarea");
    if (textarea) textarea.value = "";
  };
  const syncInlineReplyButtons = (activeId) => {
    document.querySelectorAll("[data-reply-to]").forEach((button) => {
      button.setAttribute("aria-expanded", activeId && button.dataset.replyTo === activeId ? "true" : "false");
    });
  };

  document.querySelectorAll("[data-reply-to]").forEach((button) => {
    button.addEventListener("click", () => {
      const replyId = button.dataset.replyTo;
      const form = document.querySelector(`[data-inline-reply-form="${replyId}"]`);
      if (!form) return;

      document.querySelectorAll("[data-inline-reply-form]").forEach((otherForm) => {
        if (otherForm !== form) closeInlineReply(otherForm);
      });

      const isOpen = activeReplyCommentId === replyId && !form.classList.contains("d-none");
      if (isOpen) {
        closeInlineReply(form);
        activeReplyCommentId = null;
        syncInlineReplyButtons(null);
        return;
      }

      activeReplyCommentId = replyId;
      form.classList.remove("d-none");
      form.classList.add("is-open");
      syncInlineReplyButtons(replyId);
      const textarea = form.querySelector("textarea");
      if (textarea) {
        textarea.placeholder = "\u56de\u590d @" + (button.dataset.replyName || "") + "\uff1a";
        window.requestAnimationFrame(() => textarea.focus());
      }
    });
  });

  document.querySelectorAll("[data-inline-reply-cancel]").forEach((button) => {
    button.addEventListener("click", () => {
      const form = button.closest("[data-inline-reply-form]");
      closeInlineReply(form);
      activeReplyCommentId = null;
      syncInlineReplyButtons(null);
    });
  });

  const closeEmojiDrawer = (rootEl) => {
    if (!rootEl) return;
    const drawer = rootEl.querySelector("[data-emoji-drawer]");
    const toggle = rootEl.querySelector("[data-emoji-toggle]");
    if (drawer) drawer.hidden = true;
    if (toggle) toggle.setAttribute("aria-expanded", "false");
  };
  const closeOtherEmojiDrawers = (activeRoot) => {
    document.querySelectorAll("[data-emoji-drawer-root]").forEach((rootEl) => {
      if (rootEl !== activeRoot) closeEmojiDrawer(rootEl);
    });
  };

  document.querySelectorAll("[data-emoji-toggle]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const rootEl = button.closest("[data-emoji-drawer-root]");
      const drawer = rootEl ? rootEl.querySelector("[data-emoji-drawer]") : null;
      if (!drawer || !rootEl) return;
      const isOpening = drawer.hidden;
      closeOtherEmojiDrawers(rootEl);
      drawer.hidden = !isOpening;
      button.setAttribute("aria-expanded", String(isOpening));
      if (isOpening) {
        window.requestAnimationFrame(() => drawer.querySelector("[data-emoji]")?.focus());
      }
    });
  });

  document.addEventListener("click", (event) => {
    document.querySelectorAll("[data-emoji-drawer-root]").forEach((rootEl) => {
      if (!rootEl.contains(event.target)) closeEmojiDrawer(rootEl);
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    document.querySelectorAll("[data-emoji-drawer-root]").forEach(closeEmojiDrawer);
  });

  document.querySelectorAll("textarea[data-autoresize]").forEach((textarea) => {
    const resize = () => {
      textarea.style.height = "auto";
      textarea.style.height = `${textarea.scrollHeight}px`;
    };
    textarea.addEventListener("input", resize);
    window.requestAnimationFrame(resize);
  });

  document.querySelectorAll("[data-course-reply]").forEach((button) => {
    button.addEventListener("click", () => {
      const form = document.querySelector(`[data-course-reply-form="${button.dataset.courseReply}"]`);
      if (!form) return;
      form.classList.toggle("d-none");
      const textarea = form.querySelector("textarea");
      const parentInput = form.querySelector("input[name='parent_id']");
      const replyToInput = form.querySelector("input[name='reply_to_id']");
      if (parentInput) parentInput.value = button.dataset.courseRoot || button.dataset.courseParent || "";
      if (replyToInput) replyToInput.value = button.dataset.courseReplyTo || button.dataset.courseParent || "";
      if (textarea && !form.classList.contains("d-none")) {
        textarea.focus();
        textarea.placeholder = button.dataset.courseReplyName ? `回复 ${button.dataset.courseReplyName}` : "写下回复";
      }
    });
  });

  document.querySelectorAll("[data-emoji-picker]").forEach((picker) => {
    picker.addEventListener("click", (event) => {
      const button = event.target.closest("[data-emoji]");
      if (!button) return;
      const explicitTarget = picker.dataset.emojiTarget ? document.querySelector(picker.dataset.emojiTarget) : null;
      const form = picker.closest("form");
      const textarea = explicitTarget || (form ? form.querySelector("textarea") : null);
      if (!textarea) return;
      const emoji = button.dataset.emoji;
      const start = textarea.selectionStart ?? textarea.value.length;
      const end = textarea.selectionEnd ?? textarea.value.length;
      textarea.value = `${textarea.value.slice(0, start)}${emoji}${textarea.value.slice(end)}`;
      textarea.focus();
      const next = start + emoji.length;
      textarea.setSelectionRange(next, next);
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
  });

  document.querySelectorAll("[data-rating-control]").forEach((control) => {
    const input = control.querySelector("input[name='score']");
    const text = control.querySelector("[data-rating-text]");
    const buttons = Array.from(control.querySelectorAll("[data-score]"));
    const stars = Array.from(control.querySelectorAll(".rating-star-shell .bi"));
    const format = (score) => `${score} 分 / ${score / 2} 星`;
    const paint = (score, persist) => {
      const value = Number(score || input.value || 8);
      if (persist) input.value = value;
      if (text) text.textContent = format(value);
      buttons.forEach((button) => {
        button.classList.toggle("active", Number(button.dataset.score) <= value);
      });
      stars.forEach((icon, index) => {
        const fullScore = (index + 1) * 2;
        icon.classList.remove("bi-star", "bi-star-half", "bi-star-fill");
        if (value >= fullScore) {
          icon.classList.add("bi-star-fill");
        } else if (value === fullScore - 1) {
          icon.classList.add("bi-star-half");
        } else {
          icon.classList.add("bi-star");
        }
      });
    };
    const apply = (score) => paint(score, true);
    const preview = (score) => paint(score, false);
    apply(input.value || 8);
    buttons.forEach((button) => {
      button.addEventListener("mouseenter", () => preview(button.dataset.score));
      button.addEventListener("click", () => apply(button.dataset.score));
    });
    control.addEventListener("mouseleave", () => apply(input.value || 8));
  });

  document.querySelectorAll("[data-auth-carousel]").forEach((poster) => {
    const slides = Array.from(poster.querySelectorAll(".auth-poster-slide"));
    if (slides.length <= 1) return;
    let activeIndex = Math.max(0, slides.findIndex((slide) => slide.classList.contains("active")));
    window.setInterval(() => {
      slides[activeIndex].classList.remove("active");
      activeIndex = (activeIndex + 1) % slides.length;
      slides[activeIndex].classList.add("active");
    }, 5000);
  });

  if (window.gsap && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    const authBrandCopy = document.querySelector(".auth-brand-copy");
    if (authBrandCopy) {
      gsap.from(authBrandCopy, { opacity: 0, y: 24, duration: 0.8, ease: "power2.out" });
    }
    gsap.utils.toArray(".course-card, .post-row, .review-item").forEach((item) => {
      gsap.fromTo(
        item,
        { y: 14, scale: 0.995 },
        {
          y: 0,
          scale: 1,
          duration: 0.45,
          ease: "power2.out",
          scrollTrigger: { trigger: item, start: "top 92%", once: true },
        }
      );
    });
  }
})();
