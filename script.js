document.documentElement.classList.add("js");

const avatarStage = document.querySelector("#avatar-stage");
const avatarCanvas = document.querySelector("#avatar-canvas");
const avatarStatus = document.querySelector("#avatar-status");
const progressBar = document.querySelector("#scroll-progress");
const menuButton = document.querySelector(".menu-toggle");
const navigation = document.querySelector("#primary-navigation");
const year = document.querySelector("#year");
const cursorBubble = document.querySelector("#cursor-bubble");

if (year) year.textContent = String(new Date().getFullYear());

if (cursorBubble && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
  const moveCursorBubble = (event) => {
    if (event.pointerType === "touch") return;
    cursorBubble.style.setProperty("--cursor-x", `${event.clientX}px`);
    cursorBubble.style.setProperty("--cursor-y", `${event.clientY}px`);
    document.body.classList.add("cursor-bubble-visible");
  };
  const hideCursorBubble = () => document.body.classList.remove("cursor-bubble-visible");

  document.addEventListener("pointermove", moveCursorBubble, { passive: true });
  document.addEventListener("pointerout", (event) => {
    if (!event.relatedTarget) hideCursorBubble();
  });
  window.addEventListener("blur", hideCursorBubble);
}

const timeline = document.querySelector(".timeline");
if (timeline) {
  let timelineFrame = 0;
  let timelineIdleTimer = 0;
  let pointerY = null;
  const updateTimelineProgress = () => {
    timelineFrame = 0;
    const bounds = timeline.getBoundingClientRect();
    const trackTop = 11;
    const trackHeight = Math.max(bounds.height - 31, 1);
    const progress = pointerY === null
      ? (window.innerHeight * 0.68 - bounds.top) / Math.max(bounds.height, 1)
      : (pointerY - bounds.top - trackTop) / trackHeight;
    const clampedProgress = Math.max(0, Math.min(1, progress));
    timeline.style.setProperty("--timeline-progress", String(clampedProgress));
  };
  const scheduleTimelineProgress = () => {
    if (!timelineFrame) timelineFrame = window.requestAnimationFrame(updateTimelineProgress);
    timeline.classList.add("is-flowing");
    window.clearTimeout(timelineIdleTimer);
    timelineIdleTimer = window.setTimeout(() => timeline.classList.remove("is-flowing"), 220);
  };
  timeline.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    pointerY = event.clientY;
    scheduleTimelineProgress();
  }, { passive: true });
  timeline.addEventListener("pointerleave", () => {
    pointerY = null;
    scheduleTimelineProgress();
  }, { passive: true });

  updateTimelineProgress();
  window.addEventListener("scroll", scheduleTimelineProgress, { passive: true });
  window.addEventListener("resize", scheduleTimelineProgress, { passive: true });
}

const avatarVideoBackground = document.querySelector("#avatar-video-background");
const avatarVideo = document.querySelector("#avatar-video");
if (avatarVideoBackground && avatarVideo) {
  const supportsHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const avatarCanvasElement = document.createElement("canvas");
  const avatarContext = avatarCanvasElement.getContext("2d", { alpha: true });
  const frameCount = 60;
  const frames = new Array(frameCount);
  let targetProgress = .5;
  let currentProgress = .5;
  let pointerY = .5;
  let hasVideoInput = false;
  let previousFrameTime = 0;
  let animationFrame = 0;
  let motionStartTime = 0;
  let lastRenderedFrameIndex = -1;
  let cacheStarted = false;

  if (avatarContext) {
    avatarCanvasElement.className = "avatar-video-canvas";
    avatarCanvasElement.setAttribute("aria-hidden", "true");
    avatarVideoBackground.insertBefore(avatarCanvasElement, avatarVideo);
  }

  avatarVideo.muted = true;
  avatarVideo.playsInline = true;
  avatarVideo.setAttribute("webkit-playsinline", "");
  avatarVideo.preload = "auto";
  avatarVideo.controls = false;

  const onMouseMove = (event) => {
    hasVideoInput = true;
    targetProgress = Math.max(0, Math.min(1, event.clientX / Math.max(window.innerWidth, 1)));
    pointerY = Math.max(0, Math.min(1, event.clientY / Math.max(window.innerHeight, 1)));
  };
  if (supportsHover) window.addEventListener("mousemove", onMouseMove, { passive: true });

  const updateVideoFromScroll = () => {
    hasVideoInput = true;
    targetProgress = Math.max(
      0,
      Math.min(1, window.scrollY / Math.max(document.documentElement.scrollHeight - window.innerHeight, 1))
    );
  };
  window.addEventListener("scroll", updateVideoFromScroll, { passive: true });

  const unlockVideo = () => {
    if (avatarVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA || !avatarVideo.paused) return;
    avatarVideo.play()
      .then(() => avatarVideo.pause())
      .catch((error) => console.debug("The background avatar video could not be unlocked yet.", error));
  };
  window.addEventListener("touchstart", unlockVideo, { once: true, passive: true });
  window.addEventListener("scroll", unlockVideo, { once: true, passive: true });

  const drawCover = (source, sourceWidth, sourceHeight) => {
    if (!avatarContext || !sourceWidth || !sourceHeight) return;
    const canvasWidth = avatarCanvasElement.width;
    const canvasHeight = avatarCanvasElement.height;
    const scale = Math.max(canvasWidth / sourceWidth, canvasHeight / sourceHeight);
    const drawWidth = sourceWidth * scale;
    const drawHeight = sourceHeight * scale;
    avatarContext.clearRect(0, 0, canvasWidth, canvasHeight);
    avatarContext.drawImage(
      source,
      (canvasWidth - drawWidth) / 2,
      (canvasHeight - drawHeight) / 2,
      drawWidth,
      drawHeight
    );
  };

  const resizeAvatarCanvas = () => {
    if (!avatarContext) return;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.max(1, Math.round(window.innerWidth * pixelRatio));
    const height = Math.max(1, Math.round(window.innerHeight * pixelRatio));
    if (avatarCanvasElement.width === width && avatarCanvasElement.height === height) return;
    avatarCanvasElement.width = width;
    avatarCanvasElement.height = height;
    const frame = frames[lastRenderedFrameIndex];
    if (frame) {
      drawCover(frame, frame.width, frame.height);
    } else if (avatarVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      drawCover(avatarVideo, avatarVideo.videoWidth, avatarVideo.videoHeight);
    }
  };

  const renderCachedFrame = () => {
    if (!avatarContext || !frames.some(Boolean)) return;
    const desiredIndex = Math.round(currentProgress * (frameCount - 1));
    let frameIndex = desiredIndex;
    while (frameIndex >= 0 && !frames[frameIndex]) frameIndex -= 1;
    if (frameIndex < 0) {
      frameIndex = desiredIndex;
      while (frameIndex < frameCount && !frames[frameIndex]) frameIndex += 1;
    }
    if (frameIndex < 0 || frameIndex >= frameCount || frameIndex === lastRenderedFrameIndex) return;
    const frame = frames[frameIndex];
    drawCover(frame, frame.width, frame.height);
    lastRenderedFrameIndex = frameIndex;
  };

  const seekTo = (time) => new Promise((resolve, reject) => {
    if (avatarVideo.readyState < HTMLMediaElement.HAVE_METADATA ||
        !Number.isFinite(avatarVideo.duration) || avatarVideo.duration <= 0 ||
        !Number.isFinite(time)) {
      reject(new Error("The background avatar video is not ready to seek."));
      return;
    }
    if (Math.abs(avatarVideo.currentTime - time) < .001 &&
        avatarVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      resolve();
      return;
    }
    const onSeeked = () => {
      avatarVideo.removeEventListener("error", onError);
      resolve();
    };
    const onError = () => {
      avatarVideo.removeEventListener("seeked", onSeeked);
      reject(avatarVideo.error || new Error("The background avatar video seek failed."));
    };
    avatarVideo.addEventListener("seeked", onSeeked, { once: true });
    avatarVideo.addEventListener("error", onError, { once: true });
    try {
      avatarVideo.currentTime = time;
    } catch (error) {
      avatarVideo.removeEventListener("seeked", onSeeked);
      avatarVideo.removeEventListener("error", onError);
      reject(error);
    }
  });

  const cacheVideoFrames = async () => {
    if (cacheStarted || !avatarContext || avatarVideo.readyState < HTMLMediaElement.HAVE_METADATA ||
        !avatarVideo.videoWidth || !Number.isFinite(avatarVideo.duration) || avatarVideo.duration <= 0) return;
    cacheStarted = true;
    const frameWidth = Math.min(960, avatarVideo.videoWidth);
    const frameHeight = Math.max(1, Math.round(frameWidth * avatarVideo.videoHeight / avatarVideo.videoWidth));
    const captureCanvas = document.createElement("canvas");
    captureCanvas.width = frameWidth;
    captureCanvas.height = frameHeight;
    const captureContext = captureCanvas.getContext("2d");
    if (!captureContext) {
      console.error("The background avatar frame cache could not create a 2D context.");
      return;
    }

    for (let index = 0; index < frameCount; index += 1) {
      const sampleTime = avatarVideo.duration * index / (frameCount - 1);
      try {
        await seekTo(sampleTime);
        captureContext.drawImage(avatarVideo, 0, 0, frameWidth, frameHeight);
        frames[index] = typeof createImageBitmap === "function"
          ? await createImageBitmap(captureCanvas)
          : (() => {
              const cachedCanvas = document.createElement("canvas");
              cachedCanvas.width = frameWidth;
              cachedCanvas.height = frameHeight;
              cachedCanvas.getContext("2d").drawImage(captureCanvas, 0, 0);
              return cachedCanvas;
            })();
        renderCachedFrame();
      } catch (error) {
        console.error(`The background avatar frame ${index + 1} could not be cached.`, error);
      }
    }
  };

  const animateAvatarVideo = (time) => {
    animationFrame = 0;
    const delta = previousFrameTime ? Math.min((time - previousFrameTime) / 1000, .05) : .016;
    previousFrameTime = time;

    if (!supportsHover && !hasVideoInput && !reducedMotion.matches && avatarVideo.duration) {
      const progress = ((time - motionStartTime) / 11000) % 2;
      targetProgress = progress <= 1 ? progress : 2 - progress;
    }

    const ease = 1 - Math.exp(-delta * 7);
    currentProgress += (targetProgress - currentProgress) * ease;
    avatarVideoBackground.style.setProperty(
      "--video-shift-y",
      `${(reducedMotion.matches ? 0 : (pointerY - .5) * 8).toFixed(2)}px`
    );
    renderCachedFrame();
    if (!document.hidden) animationFrame = window.requestAnimationFrame(animateAvatarVideo);
  };

  const startAvatarVideo = () => {
    if (!document.hidden && !animationFrame) {
      previousFrameTime = 0;
      animationFrame = window.requestAnimationFrame(animateAvatarVideo);
    }
  };

  const onVideoReady = () => {
    if (avatarVideo.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !avatarVideo.videoWidth) return;
    resizeAvatarCanvas();
    drawCover(avatarVideo, avatarVideo.videoWidth, avatarVideo.videoHeight);
    motionStartTime = performance.now();
    startAvatarVideo();
    cacheVideoFrames();
  };

  avatarVideo.addEventListener("error", () => {
    console.error("The background avatar video could not be loaded.", avatarVideo.error);
    avatarVideoBackground.hidden = true;
  }, { once: true });
  avatarVideo.addEventListener("loadeddata", onVideoReady, { once: true });
  if (avatarVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) onVideoReady();
  window.addEventListener("resize", resizeAvatarCanvas, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && animationFrame) {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = 0;
      previousFrameTime = 0;
    } else startAvatarVideo();
  });
}

const skillBallStage = document.querySelector("#skill-balls-stage");
if (skillBallStage && window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const stageBalls = Array.from(skillBallStage.querySelectorAll(".skill-ball"));
  const ballStates = stageBalls.map((element) => ({
    element,
    homeX: 0,
    homeY: 0,
    radius: element.offsetWidth * .46,
    x: 0,
    y: 0,
    velocityX: 0,
    velocityY: 0,
    accelerationX: 0,
    accelerationY: 0,
    rotation: 0,
    rotationVelocity: 0,
  }));
  let pointer = null;
  let frameId = 0;
  let previousFrameTime = 0;

  const measureStage = () => {
    ballStates.forEach((ball) => {
      ball.homeX = ball.element.offsetLeft + ball.element.offsetWidth / 2;
      ball.homeY = ball.element.offsetTop + ball.element.offsetHeight / 2;
      ball.radius = ball.element.offsetWidth * .46;
    });
  };
  const requestPhysicsFrame = () => {
    if (!frameId) frameId = window.requestAnimationFrame(updateBallPhysics);
  };
  const updateBallPhysics = (time) => {
    frameId = 0;
    const deltaTime = previousFrameTime
      ? Math.min((time - previousFrameTime) / 1000, .032)
      : .016;
    previousFrameTime = time;
    const stageWidth = skillBallStage.clientWidth;
    const stageHeight = skillBallStage.clientHeight;
    let pointerInRange = false;

    ballStates.forEach((ball, index) => {
      ball.accelerationX = -ball.x * 26 - ball.velocityX * 8.5;
      ball.accelerationY = -ball.y * 26 - ball.velocityY * 8.5;

      if (pointer) {
        let distanceX = ball.homeX + ball.x - pointer.x;
        let distanceY = ball.homeY + ball.y - pointer.y;
        let distance = Math.hypot(distanceX, distanceY);
        if (distance < 1) {
          const direction = index / ballStates.length * Math.PI * 2;
          distanceX = Math.cos(direction);
          distanceY = Math.sin(direction);
          distance = 1;
        }
        const influenceRadius = ball.radius + 116;
        if (distance < influenceRadius) {
          pointerInRange = true;
          const falloff = 1 - distance / influenceRadius;
          const force = falloff * falloff * 1850;
          ball.accelerationX += distanceX / distance * force;
          ball.accelerationY += distanceY / distance * force;
        }
      }
    });

    for (let firstIndex = 0; firstIndex < ballStates.length; firstIndex += 1) {
      const first = ballStates[firstIndex];
      for (let secondIndex = firstIndex + 1; secondIndex < ballStates.length; secondIndex += 1) {
        const second = ballStates[secondIndex];
        const distanceX = second.homeX + second.x - first.homeX - first.x;
        const distanceY = second.homeY + second.y - first.homeY - first.y;
        const distance = Math.max(Math.hypot(distanceX, distanceY), 1);
        const minimumDistance = first.radius + second.radius;
        if (distance < minimumDistance) {
          const collisionForce = (minimumDistance - distance) * 58;
          const normalX = distanceX / distance;
          const normalY = distanceY / distance;
          first.accelerationX -= normalX * collisionForce;
          first.accelerationY -= normalY * collisionForce;
          second.accelerationX += normalX * collisionForce;
          second.accelerationY += normalY * collisionForce;
        }
      }
    }

    let stillMoving = pointerInRange;
    ballStates.forEach((ball) => {
      ball.velocityX += ball.accelerationX * deltaTime;
      ball.velocityY += ball.accelerationY * deltaTime;
      ball.x += ball.velocityX * deltaTime;
      ball.y += ball.velocityY * deltaTime;
      ball.rotationVelocity += (ball.velocityX * .035 - ball.rotation * 12) * deltaTime;
      ball.rotationVelocity *= Math.exp(-7 * deltaTime);
      ball.rotation += ball.rotationVelocity * deltaTime;

      const minX = ball.radius - ball.homeX;
      const maxX = stageWidth - ball.radius - ball.homeX;
      const minY = ball.radius - ball.homeY;
      const maxY = stageHeight - ball.radius - ball.homeY;
      if (ball.x < minX || ball.x > maxX) {
        ball.x = Math.min(maxX, Math.max(minX, ball.x));
        ball.velocityX *= -.42;
      }
      if (ball.y < minY || ball.y > maxY) {
        ball.y = Math.min(maxY, Math.max(minY, ball.y));
        ball.velocityY *= -.42;
      }

      if (Math.abs(ball.x) < .15 && Math.abs(ball.y) < .15 &&
          Math.abs(ball.velocityX) < .4 && Math.abs(ball.velocityY) < .4 &&
          Math.abs(ball.rotation) < .15 && Math.abs(ball.rotationVelocity) < .4) {
        ball.x = 0;
        ball.y = 0;
        ball.velocityX = 0;
        ball.velocityY = 0;
        ball.rotation = 0;
        ball.rotationVelocity = 0;
      } else {
        stillMoving = true;
      }

      ball.element.style.setProperty("--ball-x", `${ball.x.toFixed(2)}px`);
      ball.element.style.setProperty("--ball-y", `${ball.y.toFixed(2)}px`);
      ball.element.style.setProperty("--ball-rotation", `${ball.rotation.toFixed(2)}deg`);
    });

    if (stillMoving) requestPhysicsFrame();
    else previousFrameTime = 0;
  };

  skillBallStage.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    const bounds = skillBallStage.getBoundingClientRect();
    pointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    requestPhysicsFrame();
  }, { passive: true });
  skillBallStage.addEventListener("pointerleave", () => {
    pointer = null;
    requestPhysicsFrame();
  });
  window.addEventListener("resize", measureStage, { passive: true });
  measureStage();
}

const toolkitSection = document.querySelector("#toolkit-playground");
const toolkitCanvas = document.querySelector("#toolkit-canvas");
const toolkitStatus = document.querySelector("#toolkit-status");
const toolkitSoundToggle = document.querySelector("#toolkit-sound-toggle");
if (toolkitSection && toolkitCanvas && toolkitStatus) {
  const Matter = window.Matter;
  const showToolkitError = (message) => {
    toolkitCanvas.hidden = true;
    toolkitStatus.hidden = false;
    toolkitStatus.textContent = message;
    console.error(message);
  };

  if (!Matter) {
    showToolkitError("The physics playground could not load. Please check your connection and reload the page.");
  } else {
    const context = toolkitCanvas.getContext("2d");
    if (!context) {
      showToolkitError("The physics playground could not start because this browser does not support canvas.");
    } else {
      const {
        Bodies,
        Body,
        Composite,
        Engine,
        Events,
        Mouse,
        MouseConstraint,
      } = Matter;
      const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
      const toolkitSoundLabel = toolkitSoundToggle?.querySelector(".toolkit-sound-label");
      let audioContext = null;
      let soundsMuted = false;
      const updateSoundToggle = () => {
        if (!toolkitSoundToggle) return;
        toolkitSoundToggle.setAttribute("aria-pressed", String(!soundsMuted));
        if (toolkitSoundLabel) toolkitSoundLabel.textContent = soundsMuted ? "Muted" : "Sound on";
      };
      const disableToolkitSounds = (message, error) => {
        soundsMuted = true;
        if (toolkitSoundToggle) {
          toolkitSoundToggle.disabled = true;
          toolkitSoundToggle.setAttribute("aria-pressed", "false");
        }
        if (toolkitSoundLabel) toolkitSoundLabel.textContent = "Audio unavailable";
        if (error) console.error(message, error);
        else console.error(message);
      };
      const unlockToolkitAudio = () => {
        if (soundsMuted || !AudioContextConstructor) return;
        if (!audioContext) {
          try {
            audioContext = new AudioContextConstructor();
          } catch (error) {
            disableToolkitSounds("Toolkit audio could not be initialized.", error);
            return;
          }
        }
        if (audioContext.state === "suspended") {
          audioContext.resume().catch((error) => {
            console.error("Toolkit audio could not be resumed.", error);
          });
        }
      };
      if (!AudioContextConstructor) {
        disableToolkitSounds("Toolkit sounds are unavailable because Web Audio is not supported.");
      } else {
        toolkitSection.addEventListener("pointerdown", unlockToolkitAudio);
        toolkitSoundToggle?.addEventListener("click", () => {
          soundsMuted = !soundsMuted;
          updateSoundToggle();
          if (!soundsMuted) unlockToolkitAudio();
        });
      }
      const ballCategory = 0x0001;
      const cursorCategory = 0x0002;
      const tools = [
        { mark: "Pr", caption: "PREMIERE PRO", accent: "#6667e8" },
        { mark: "Ae", caption: "AFTER EFFECTS", accent: "#7651ce" },
        { mark: "Ps", caption: "PHOTOSHOP", accent: "#1687d9" },
        { mark: "Ai", caption: "ILLUSTRATOR", accent: "#e87818" },
        { mark: "Figma", caption: "DESIGN", accent: "#e34f69" },
        { mark: "DaVinci", caption: "RESOLVE", accent: "#ac8124" },
        { mark: "Canva", caption: "DESIGN", accent: "#078f9e" },
        { mark: "Blender", caption: "3D", accent: "#d86e16" },
        { mark: "HTML", caption: "WEB", accent: "#d84b29" },
        { mark: "CSS", caption: "STYLES", accent: "#246cb2" },
        { mark: "JS", caption: "INTERACTION", accent: "#927500" },
        { mark: "Python", caption: "FULL STACK", accent: "#356d9d" },
        { mark: "Web Dev", caption: "BUILD", accent: "#247b8e" },
        { mark: "Video", caption: "EDITING", accent: "#895ac7" },
        { mark: "Design", caption: "GRAPHIC", accent: "#be5e99" },
      ];
      const engine = Engine.create({
        enableSleeping: false,
        positionIterations: 12,
        velocityIterations: 10,
      });
      engine.gravity.x = 0;
      engine.gravity.y = 1.1;
      engine.gravity.scale = .001;

      const balls = [];
      const ballForBody = new Map();
      let walls = [];
      let width = 0;
      let height = 0;
      let pixelRatio = 1;
      let ballScale = 1;
      let cursorActive = false;
      let animationFrame = 0;
      let previousTime = 0;
      let sectionVisible = false;
      const cursorBody = Bodies.circle(-200, -200, 46, {
        isStatic: true,
        label: "toolkit-cursor-pusher",
        collisionFilter: { category: cursorCategory, mask: ballCategory },
      });
      Composite.add(engine.world, cursorBody);

      const mouse = Mouse.create(toolkitCanvas);
      const mouseConstraint = MouseConstraint.create(engine, {
        mouse,
        collisionFilter: { category: 0x0004, mask: ballCategory },
        constraint: {
          stiffness: .16,
          damping: .12,
          render: { visible: false },
        },
      });
      Composite.add(engine.world, mouseConstraint);

      const createWalls = () => {
        if (walls.length) Composite.remove(engine.world, walls);
        const thickness = 90;
        const maximumRadius = (38 + 3 * 2.5) * ballScale;
        const edgeInset = Math.max(maximumRadius * .55 + 3, 24);
        const bottomInset = Math.max(56 * ballScale, 48);
        walls = [
          Bodies.rectangle(width / 2, edgeInset - thickness / 2, width + thickness * 2, thickness, { isStatic: true, label: "toolkit-ceiling" }),
          Bodies.rectangle(width / 2, height - bottomInset + thickness / 2, width + thickness * 2, thickness, { isStatic: true, label: "toolkit-floor" }),
          Bodies.rectangle(edgeInset - thickness / 2, height / 2, thickness, height + thickness * 2, { isStatic: true, label: "toolkit-left-wall" }),
          Bodies.rectangle(width - edgeInset + thickness / 2, height / 2, thickness, height + thickness * 2, { isStatic: true, label: "toolkit-right-wall" }),
        ];
        Composite.add(engine.world, walls);
      };

      const positionForTool = (index, scale) => {
        const columns = 4;
        const column = index % columns;
        const row = Math.floor(index / columns);
        const spacingX = Math.min(105 * scale, Math.max(66 * scale, (width - 100 * scale) / columns));
        const spacingY = 96 * scale;
        return {
          x: width / 2 + (column - (columns - 1) / 2) * spacingX + (row % 2 ? 7 : -7) * scale,
          y: height / 2 + (row - 1.5) * spacingY + (column % 2 ? 5 : -5) * scale,
        };
      };

      const resizePlayground = () => {
        const bounds = toolkitSection.getBoundingClientRect();
        const previousWidth = width;
        const previousHeight = height;
        const previousScale = ballScale;
        width = Math.max(bounds.width, 1);
        height = Math.max(bounds.height, 1);
        const worldSizeChanged = width !== previousWidth || height !== previousHeight;
        pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        ballScale = Math.min(1, Math.max(.72, width / 760));
        toolkitCanvas.width = Math.round(width * pixelRatio);
        toolkitCanvas.height = Math.round(height * pixelRatio);
        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

        if (!balls.length) {
          tools.forEach((tool, index) => {
            const home = positionForTool(index, ballScale);
            const radius = (38 + (index % 4) * 2.5) * ballScale;
            const body = Bodies.circle(home.x, home.y, radius, {
              label: `toolkit-${tool.mark}`,
              restitution: .78,
              friction: .08,
              frictionAir: .008,
              density: .001,
              collisionFilter: {
                category: ballCategory,
                mask: ballCategory | cursorCategory | 0x0004,
              },
            });
            balls.push({
              body,
              radius,
              homeX: home.x,
              homeY: home.y,
              squash: 0,
              squashVelocity: 0,
              squashAngle: 0,
              lastSoundAt: -Infinity,
              ...tool,
            });
            ballForBody.set(body, balls[balls.length - 1]);
          });
          Composite.add(engine.world, balls.map((ball) => ball.body));
          Body.scale(cursorBody, ballScale, ballScale);
        } else if (worldSizeChanged || ballScale !== previousScale) {
          const scaleRatio = ballScale / previousScale;
          balls.forEach((ball, index) => {
            const home = positionForTool(index, ballScale);
            if (scaleRatio !== 1) {
              Body.scale(ball.body, scaleRatio, scaleRatio);
              ball.radius *= scaleRatio;
            }
            ball.homeX = home.x;
            ball.homeY = home.y;
            Body.setPosition(ball.body, home);
            Body.setVelocity(ball.body, { x: 0, y: 0 });
            Body.setAngle(ball.body, 0);
            Body.setAngularVelocity(ball.body, 0);
            ball.squash = 0;
            ball.squashVelocity = 0;
            ball.squashAngle = 0;
          });
          if (scaleRatio !== 1) Body.scale(cursorBody, scaleRatio, scaleRatio);
        }

        cursorActive = false;
        Body.setPosition(cursorBody, { x: -200, y: -200 });
        createWalls();
        drawBalls();
      };

      const drawBalls = () => {
        context.clearRect(0, 0, width, height);
        balls.forEach((ball) => {
          const { body, radius } = ball;
          const speed = Math.hypot(body.velocity.x, body.velocity.y);
          const velocityStretch = Math.min(.12, speed * .003);
          const velocityAngle = speed > .01 ? Math.atan2(body.velocity.y, body.velocity.x) - body.angle : 0;
          const impactAngle = ball.squashAngle - body.angle;
          context.save();
          context.translate(body.position.x, body.position.y);
          context.rotate(body.angle);
          if (velocityStretch > 0) {
            context.rotate(velocityAngle);
            context.scale(1 + velocityStretch, 1 - velocityStretch * .55);
            context.rotate(-velocityAngle);
          }
          context.rotate(impactAngle);
          context.scale(1 - ball.squash, 1 + ball.squash);
          context.rotate(-impactAngle);
          context.shadowColor = "rgba(0,0,0,.32)";
          context.shadowBlur = radius * .28;
          context.shadowOffsetY = radius * .18;
          const sphere = context.createRadialGradient(-radius * .34, -radius * .4, radius * .03, 0, 0, radius * 1.14);
          sphere.addColorStop(0, "#ffffff");
          sphere.addColorStop(.34, "#fffefe");
          sphere.addColorStop(.72, "#e5e6f0");
          sphere.addColorStop(1, "#9296aa");
          context.beginPath();
          context.arc(0, 0, radius, 0, Math.PI * 2);
          context.fillStyle = sphere;
          context.fill();
          context.shadowBlur = 0;
          context.shadowOffsetY = 0;
          context.strokeStyle = "rgba(255,255,255,.88)";
          context.lineWidth = Math.max(1, radius * .025);
          context.stroke();

          context.beginPath();
          context.ellipse(-radius * .33, -radius * .39, radius * .29, radius * .12, -.46, 0, Math.PI * 2);
          context.fillStyle = "rgba(255,255,255,.72)";
          context.fill();
          context.beginPath();
          context.arc(radius * .48, radius * .47, radius * .15, 0, Math.PI * 2);
          context.fillStyle = "rgba(111,118,148,.1)";
          context.fill();

          const markSize = ball.mark.length > 6 ? radius * .34 : ball.mark.length > 4 ? radius * .39 : radius * .52;
          context.textAlign = "center";
          context.textBaseline = "middle";
          context.fillStyle = ball.accent;
          context.font = `800 ${markSize}px Manrope, sans-serif`;
          context.shadowColor = "rgba(255,255,255,.7)";
          context.shadowBlur = 2;
          context.fillText(ball.mark, 0, -radius * .07, radius * 1.55);
          context.shadowBlur = 0;
          context.fillStyle = "rgba(49,48,64,.78)";
          context.font = `700 ${Math.max(6, radius * .17)}px "DM Sans", sans-serif`;
          context.letterSpacing = `${Math.max(.3, radius * .012)}px`;
          context.fillText(ball.caption, 0, radius * .31, radius * 1.62);
          context.restore();
        });
      };

      const updatePlayground = (time) => {
        animationFrame = 0;
        const delta = previousTime ? Math.min(time - previousTime, 16.666) : 16.666;
        previousTime = time;
        Engine.update(engine, delta / 2);
        Engine.update(engine, delta / 2);
        const deltaSeconds = delta / 1000;
        balls.forEach((ball) => {
          ball.squashVelocity += (-ball.squash * 180 - ball.squashVelocity * 17) * deltaSeconds;
          ball.squash = Math.max(-.08, Math.min(.28, ball.squash + ball.squashVelocity * deltaSeconds));
        });
        drawBalls();
        if (sectionVisible) animationFrame = window.requestAnimationFrame(updatePlayground);
        else previousTime = 0;
      };

      const startPlayground = () => {
        if (sectionVisible && !animationFrame) {
          previousTime = 0;
          animationFrame = window.requestAnimationFrame(updatePlayground);
        }
      };
      const stopPlayground = () => {
        if (animationFrame) window.cancelAnimationFrame(animationFrame);
        animationFrame = 0;
        previousTime = 0;
      };

      toolkitCanvas.addEventListener("pointermove", (event) => {
        const canvasBounds = toolkitCanvas.getBoundingClientRect();
        const point = {
          x: (event.clientX - canvasBounds.left) * width / canvasBounds.width,
          y: (event.clientY - canvasBounds.top) * height / canvasBounds.height,
        };
        Body.setPosition(cursorBody, point, cursorActive);
        cursorActive = true;
      }, { passive: true });
      toolkitCanvas.addEventListener("pointerleave", () => {
        cursorActive = false;
        Body.setPosition(cursorBody, { x: -200, y: -200 });
      });

      resizePlayground();
      Events.on(engine, "collisionStart", ({ pairs }) => {
        pairs.forEach((pair) => {
          const { bodyA, bodyB, collision } = pair;
          const normal = collision.normal;
          const relativeVelocityX = bodyA.velocity.x - bodyB.velocity.x;
          const relativeVelocityY = bodyA.velocity.y - bodyB.velocity.y;
          const impactSpeed = Math.abs(relativeVelocityX * normal.x + relativeVelocityY * normal.y);
          const ballA = ballForBody.get(bodyA);
          const ballB = ballForBody.get(bodyB);
          const isBallCollision = Boolean(ballA && ballB);
          const impactingBalls = [ballA, ballB].filter(Boolean);
          const otherBody = ballA ? bodyB : bodyA;
          const isBoundaryCollision = impactingBalls.length === 1 &&
            otherBody.isStatic &&
            /^(toolkit-ceiling|toolkit-floor|toolkit-left-wall|toolkit-right-wall)$/.test(otherBody.label);
          if (impactSpeed > 1.5 && (isBallCollision || isBoundaryCollision)) {
            const now = performance.now();
            if (!impactingBalls.some((ball) => now - ball.lastSoundAt < 60) &&
                audioContext?.state === "running" && !soundsMuted) {
              const pitchVariation = 1 + (Math.random() - .5) * .08;
              const impactAmount = Math.min(1, (impactSpeed - 1.5) / 9);
              const duration = isBallCollision ? .095 : .16;
              const baseFrequency = (isBallCollision
                ? 380 + impactAmount * 190
                : 145 + impactAmount * 105) * pitchVariation;
              const peakGain = isBallCollision
                ? .008 + impactAmount * .038
                : .012 + impactAmount * .052;
              const oscillator = audioContext.createOscillator();
              const envelope = audioContext.createGain();
              oscillator.type = isBallCollision ? "sine" : "triangle";
              oscillator.frequency.setValueAtTime(baseFrequency, audioContext.currentTime);
              oscillator.frequency.exponentialRampToValueAtTime(
                Math.max(35, baseFrequency * (isBallCollision ? .78 : .56)),
                audioContext.currentTime + duration * .7
              );
              envelope.gain.setValueAtTime(.0001, audioContext.currentTime);
              envelope.gain.exponentialRampToValueAtTime(peakGain, audioContext.currentTime + .004);
              envelope.gain.exponentialRampToValueAtTime(.0001, audioContext.currentTime + duration);
              oscillator.connect(envelope);
              envelope.connect(audioContext.destination);
              oscillator.onended = () => {
                oscillator.disconnect();
                envelope.disconnect();
              };
              oscillator.start();
              oscillator.stop(audioContext.currentTime + duration + .01);
              impactingBalls.forEach((ball) => { ball.lastSoundAt = now; });
            }
          }
          if (impactSpeed < .5) return;

          const squash = Math.min(.28, .15 + impactSpeed * .01);
          [bodyA, bodyB].forEach((body) => {
            const ball = ballForBody.get(body);
            if (!ball) return;
            const direction = body === bodyA ? 1 : -1;
            ball.squashAngle = Math.atan2(normal.y * direction, normal.x * direction);
            ball.squash = Math.max(ball.squash, squash);
            ball.squashVelocity = Math.min(ball.squashVelocity, -squash * 8);
          });
        });
      });
      if ("ResizeObserver" in window) {
        const toolkitResizeObserver = new ResizeObserver(resizePlayground);
        toolkitResizeObserver.observe(toolkitSection);
      } else {
        window.addEventListener("resize", resizePlayground, { passive: true });
      }

      if ("IntersectionObserver" in window) {
        const toolkitVisibilityObserver = new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            sectionVisible = entry.isIntersecting;
            if (sectionVisible) startPlayground();
            else stopPlayground();
          });
        }, { rootMargin: "100px" });
        toolkitVisibilityObserver.observe(toolkitSection);
      } else {
        sectionVisible = true;
        startPlayground();
      }
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) stopPlayground();
        else startPlayground();
      });
    }
  }
}

if (menuButton && navigation) {
  menuButton.addEventListener("click", () => {
    const isOpen = menuButton.getAttribute("aria-expanded") === "true";
    menuButton.setAttribute("aria-expanded", String(!isOpen));
    menuButton.setAttribute("aria-label", isOpen ? "Open navigation menu" : "Close navigation menu");
    navigation.classList.toggle("is-open", !isOpen);
  });

  navigation.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.setAttribute("aria-label", "Open navigation menu");
      navigation.classList.remove("is-open");
    });
  });
}

const themeSelect = document.querySelector("#theme-select");
const themePicker = document.querySelector("#theme-picker");
const themeTrigger = document.querySelector("#theme-trigger");
const themeCurrent = document.querySelector("#theme-current");
const themeOptions = document.querySelector("#theme-options");
const themeColorMeta = document.querySelector('meta[name="theme-color"]');

if (themeSelect && themePicker && themeTrigger && themeCurrent && themeOptions) {
  const availableThemes = new Set(Array.from(themeSelect.options, (option) => option.value));
  const optionButtons = Array.from(themeSelect.options, (option) => {
    const button = document.createElement("button");
    const label = document.createElement("span");
    const check = document.createElement("span");

    button.className = "theme-option";
    button.type = "button";
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", "false");
    button.tabIndex = -1;
    button.dataset.theme = option.value;
    label.textContent = option.textContent.trim();
    check.className = "theme-option-check";
    check.setAttribute("aria-hidden", "true");
    check.textContent = "✓";
    button.append(label, check);
    themeOptions.append(button);
    return button;
  });

  const closeThemeMenu = (restoreFocus = false) => {
    themeOptions.hidden = true;
    themeTrigger.setAttribute("aria-expanded", "false");
    themePicker.classList.remove("is-open");
    document.body.classList.remove("theme-picker-open");
    if (restoreFocus) themeTrigger.focus({ preventScroll: true });
  };

  const openThemeMenu = (focusSelected = false) => {
    themeOptions.hidden = false;
    themeTrigger.setAttribute("aria-expanded", "true");
    themePicker.classList.add("is-open");
    document.body.classList.add("theme-picker-open");
    if (focusSelected) optionButtons.find((button) => button.dataset.theme === themeSelect.value)?.focus();
  };

  const applyTheme = (theme, closeMenu = true) => {
    if (!availableThemes.has(theme)) return;
    document.documentElement.dataset.theme = theme;
    themeSelect.value = theme;
    themeCurrent.textContent = themeSelect.selectedOptions[0].textContent.trim();
    optionButtons.forEach((button) => {
      button.setAttribute("aria-selected", String(button.dataset.theme === theme));
    });
    localStorage.setItem("portfolio-theme", theme);
    if (themeColorMeta) {
      themeColorMeta.content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
    }
    if (closeMenu) closeThemeMenu(true);
  };

  const savedTheme = localStorage.getItem("portfolio-theme");
  applyTheme(availableThemes.has(savedTheme) ? savedTheme : themeSelect.value, false);
  themeSelect.hidden = true;
  themeSelect.tabIndex = -1;
  themeSelect.setAttribute("aria-hidden", "true");

  optionButtons.forEach((button) => {
    button.addEventListener("click", () => applyTheme(button.dataset.theme));
  });

  themeTrigger.addEventListener("click", () => {
    if (themeOptions.hidden) openThemeMenu();
    else closeThemeMenu();
  });
  themeTrigger.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openThemeMenu(true);
    } else if (event.key === "Escape" && !themeOptions.hidden) {
      event.preventDefault();
      closeThemeMenu(true);
    }
  });
  themeOptions.addEventListener("keydown", (event) => {
    const focusedIndex = optionButtons.indexOf(document.activeElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      optionButtons[(focusedIndex + direction + optionButtons.length) % optionButtons.length].focus();
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      optionButtons[event.key === "Home" ? 0 : optionButtons.length - 1].focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeThemeMenu(true);
    }
  });
  themePicker.addEventListener("pointerleave", (event) => {
    const nextTarget = event.relatedTarget;
    if (event.pointerType !== "touch" && !themeOptions.hidden &&
        !(nextTarget instanceof Node && themePicker.contains(nextTarget))) {
      closeThemeMenu(themeOptions.contains(document.activeElement));
    }
  });
  themePicker.addEventListener("focusout", () => {
    requestAnimationFrame(() => {
      if (!themePicker.contains(document.activeElement)) closeThemeMenu();
    });
  });
  document.addEventListener("pointerdown", (event) => {
    if (!themePicker.contains(event.target) && !themeOptions.hidden) closeThemeMenu();
  });
}

const companionCanvas = document.querySelector("#companion-canvas");
if (false && companionCanvas) {
  const THREE = window.THREE;
  if (!THREE) {
    console.error("The 3D companion could not load because Three.js is unavailable.");
    companionCanvas.hidden = true;
  } else {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: companionCanvas,
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
      });
    } catch (error) {
      console.error("The 3D companion renderer could not be initialized.", error);
      companionCanvas.hidden = true;
    }

    if (renderer) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(31, 1, .1, 40);
      camera.position.set(0, 1.88, 8.3);
      camera.lookAt(0, 1.88, 0);

      const hemi = new THREE.HemisphereLight(0xfff1df, 0x44332c, 2.05);
      const key = new THREE.DirectionalLight(0xffdfc1, 3.2);
      key.position.set(-3.5, 5.2, 6);
      key.castShadow = true;
      key.shadow.mapSize.set(512, 512);
      key.shadow.camera.left = -3;
      key.shadow.camera.right = 3;
      key.shadow.camera.top = 4;
      key.shadow.camera.bottom = -2;
      const fill = new THREE.PointLight(0xffbda2, 1.2, 8, 2);
      fill.position.set(2.4, 2.7, 3);
      const rim = new THREE.PointLight(0x9c84ff, 2.4, 9, 2);
      rim.position.set(2.5, 3.2, -2);
      scene.add(hemi, key, fill, rim);

      const noiseCanvas = document.createElement("canvas");
      noiseCanvas.width = 128;
      noiseCanvas.height = 128;
      const noiseContext = noiseCanvas.getContext("2d");
      const noiseImage = noiseContext.createImageData(128, 128);
      let noiseSeed = 17;
      for (let pixel = 0; pixel < noiseImage.data.length; pixel += 4) {
        noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
        const shade = 110 + (noiseSeed >>> 24) % 100;
        noiseImage.data[pixel] = shade;
        noiseImage.data[pixel + 1] = shade;
        noiseImage.data[pixel + 2] = shade;
        noiseImage.data[pixel + 3] = 255;
      }
      noiseContext.putImageData(noiseImage, 0, 0);
      const feltTexture = new THREE.CanvasTexture(noiseCanvas);
      feltTexture.wrapS = THREE.RepeatWrapping;
      feltTexture.wrapT = THREE.RepeatWrapping;
      feltTexture.repeat.set(2, 2);

      const felt = (color, roughness = .92, bumpScale = .025) => new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness: 0,
        bumpMap: feltTexture,
        bumpScale,
      });
      const skinMaterial = felt("#efb995", .94, .018);
      const skinLight = felt("#f5c5a5", .93, .016);
      const hairMaterial = felt("#70402c", .95, .04);
      const hairLight = felt("#8c5238", .95, .04);
      const hairDark = felt("#573321", .95, .035);
      const browMaterial = felt("#48291f", .94, .02);
      const sweaterMaterial = felt("#687343", .95, .04);
      const collarMaterial = felt("#7b8751", .95, .035);
      const buttonMaterial = felt("#38472d", .9, .02);
      const eyeWhite = new THREE.MeshStandardMaterial({ color: "#fffaf1", roughness: .36 });
      const irisMaterial = new THREE.MeshStandardMaterial({ color: "#8a4826", roughness: .4 });
      const pupilMaterial = new THREE.MeshStandardMaterial({ color: "#201613", roughness: .32 });
      const catchlightMaterial = new THREE.MeshBasicMaterial({ color: "#ffffff" });
      const blushMaterial = new THREE.MeshStandardMaterial({
        color: "#e97f78",
        roughness: .98,
        transparent: true,
        opacity: .34,
        depthWrite: false,
      });
      const smileMaterial = felt("#8b4b3b", .93, .01);

      const addMesh = (parent, geometry, material, position, scale) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(position[0], position[1], position[2]);
        if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
      };
      const sphere = new THREE.SphereGeometry(1, 24, 18);
      const character = new THREE.Group();
      scene.add(character);

      const sweater = new THREE.Group();
      character.add(sweater);
      addMesh(sweater, new THREE.CapsuleGeometry(.78, .46, 7, 24), sweaterMaterial, [0, .72, 0], [1.12, .72, .68]);
      addMesh(sweater, new THREE.CapsuleGeometry(.38, .32, 6, 16), sweaterMaterial, [-.66, .95, 0], [.9, .9, .95]);
      addMesh(sweater, new THREE.CapsuleGeometry(.38, .32, 6, 16), sweaterMaterial, [.66, .95, 0], [.9, .9, .95]);
      const neck = addMesh(character, new THREE.CapsuleGeometry(.19, .36, 5, 16), skinMaterial, [0, 1.58, .02]);
      neck.castShadow = true;

      const headRig = new THREE.Group();
      headRig.position.set(0, 2.55, .02);
      character.add(headRig);
      addMesh(headRig, sphere, skinMaterial, [0, 0, 0], [.72, .94, .59]);
      for (const side of [-1, 1]) {
        addMesh(headRig, sphere, skinMaterial, [side * .68, -.06, -.01], [.19, .27, .16]);
      }

      const hairBase = addMesh(headRig, sphere, hairMaterial, [0, .72, -.2], [.76, .38, .5]);
      hairBase.castShadow = true;
      for (let row = 0; row < 4; row += 1) {
        const count = 11 - row * 2;
        for (let column = 0; column < count; column += 1) {
          const x = (column - (count - 1) / 2) * .135;
          const y = .67 + row * .16 - Math.abs(x) * .12;
          const z = .19 - Math.abs(x) * .12;
          const size = .145 + ((column + row) % 3) * .018;
          const curl = addMesh(
            headRig,
            sphere,
            (column + row) % 4 === 0 ? hairLight : (column + row) % 5 === 0 ? hairDark : hairMaterial,
            [x, y, z],
            [size, size * .82, size * .8],
          );
          curl.rotation.z = ((column % 3) - 1) * .18;
        }
      }
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i += 1) {
          const curl = addMesh(
            headRig,
            sphere,
            i % 2 ? hairLight : hairMaterial,
            [side * (.65 + (i % 2) * .035), .24 - i * .17, .01],
            [.2, .24, .24],
          );
          curl.rotation.z = side * -.2;
        }
      }

      for (const side of [-1, 1]) {
        const brow = addMesh(headRig, new THREE.CapsuleGeometry(.05, .24, 5, 12), browMaterial, [side * .26, .43, .48], [.9, .4, .4]);
        brow.rotation.z = Math.PI / 2 - side * .12;
      }

      const eyeRigs = [];
      for (const side of [-1, 1]) {
        const eyeRig = new THREE.Group();
        eyeRig.position.set(side * .26, .015, .48);
        headRig.add(eyeRig);
        const eyeball = addMesh(eyeRig, sphere, eyeWhite, [0, 0, 0], [.19, .22, .13]);
        const iris = new THREE.Group();
        iris.position.set(0, 0, .098);
        eyeRig.add(iris);
        addMesh(iris, sphere, irisMaterial, [0, 0, 0], [.091, .105, .035]);
        addMesh(iris, sphere, pupilMaterial, [0, 0, .025], [.048, .061, .02]);
        addMesh(iris, sphere, catchlightMaterial, [-.025, .038, .046], [.018, .02, .012]);
        eyeRigs.push({ eyeRig, eyeball, iris });
      }

      const nose = addMesh(headRig, sphere, skinLight, [0, -.2, .62], [.19, .16, .17]);
      nose.rotation.x = -.12;
      addMesh(headRig, sphere, blushMaterial, [-.39, -.31, .46], [.16, .1, .035]);
      addMesh(headRig, sphere, blushMaterial, [.39, -.31, .46], [.16, .1, .035]);
      const smileCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-.26, -.47, .48),
        new THREE.Vector3(-.15, -.56, .53),
        new THREE.Vector3(0, -.58, .55),
        new THREE.Vector3(.15, -.56, .53),
        new THREE.Vector3(.26, -.47, .48),
      ]);
      addMesh(headRig, new THREE.TubeGeometry(smileCurve, 24, .018, 8, false), smileMaterial, [0, 0, 0]);

      const collarLeft = addMesh(sweater, new THREE.ConeGeometry(.32, .34, 4), collarMaterial, [-.2, 1.28, .48], [1, .65, .28]);
      const collarRight = addMesh(sweater, new THREE.ConeGeometry(.32, .34, 4), collarMaterial, [.2, 1.28, .48], [1, .65, .28]);
      collarLeft.rotation.z = -.35;
      collarRight.rotation.z = .35;
      for (let i = 0; i < 3; i += 1) {
        addMesh(sweater, sphere, buttonMaterial, [0, .89 - i * .22, .58], [.055, .055, .028]);
      }

      const readTheme = () => {
        const styles = getComputedStyle(document.documentElement);
        const read = (name, fallback) => styles.getPropertyValue(name).trim() || fallback;
        return {
          primary: read("--violet", "#9c84ff"),
          accent: read("--cyan", "#66e4eb"),
          background: read("--bg", "#090b14"),
        };
      };
      const applyTheme = () => {
        const colors = readTheme();
        rim.color.set(colors.primary);
        fill.color.set(colors.accent);
        hemi.groundColor.set(colors.background);
      };
      applyTheme();
      new MutationObserver(applyTheme).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });

      const resize = () => {
        const width = Math.max(companionCanvas.clientWidth, 1);
        const height = Math.max(companionCanvas.clientHeight, 1);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      };
      if ("ResizeObserver" in window) new ResizeObserver(resize).observe(companionCanvas);
      else window.addEventListener("resize", resize, { passive: true });
      resize();

      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
      const pointerTarget = new THREE.Vector2();
      const pointer = new THREE.Vector2();
      window.addEventListener("pointermove", (event) => {
        pointerTarget.x = (event.clientX / Math.max(window.innerWidth, 1) - .5) * 2;
        pointerTarget.y = (.5 - event.clientY / Math.max(window.innerHeight, 1)) * 2;
      }, { passive: true });
      let previousTime = 0;
      let nextBlink = 3500;
      let blinkStart = -1;
      let frame = 0;

      const animate = (time) => {
        frame = 0;
        const delta = previousTime ? Math.min((time - previousTime) / 1000, .05) : .016;
        previousTime = time;
        const follow = 1 - Math.exp(-delta * 5.5);
        pointer.lerp(pointerTarget, follow);
        headRig.rotation.y += (pointer.x * .27 - headRig.rotation.y) * follow;
        headRig.rotation.x += (-pointer.y * .17 - headRig.rotation.x) * follow;
        headRig.rotation.z += (-pointer.x * .045 - headRig.rotation.z) * follow;
        eyeRigs.forEach(({ eyeRig, iris }) => {
          eyeRig.rotation.y += (pointer.x * .13 - eyeRig.rotation.y) * Math.min(1, follow * 1.6);
          eyeRig.rotation.x += (-pointer.y * .11 - eyeRig.rotation.x) * Math.min(1, follow * 1.6);
          iris.position.x = pointer.x * .045;
          iris.position.y = pointer.y * .04;
        });

        if (!reducedMotion.matches) {
          const idle = Math.sin(time * .0016);
          sweater.position.y = idle * .018;
          sweater.scale.y = 1 + idle * .008;
          headRig.position.y = 2.55 + idle * .012;
          headRig.rotation.z += Math.sin(time * .0008) * .0004;
        }

        if (time >= nextBlink && blinkStart < 0) {
          blinkStart = time;
          nextBlink = time + 3000 + Math.random() * 2000;
        }
        let blink = 0;
        if (blinkStart >= 0) {
          const progress = (time - blinkStart) / 150;
          if (progress >= 1) blinkStart = -1;
          else blink = Math.sin(progress * Math.PI);
        }
        eyeRigs.forEach(({ eyeRig }) => {
          eyeRig.scale.y = 1 - blink * .92;
        });

        renderer.render(scene, camera);
        if (!document.hidden) frame = requestAnimationFrame(animate);
      };
      const start = () => {
        if (!document.hidden && !frame) frame = requestAnimationFrame(animate);
      };
      document.addEventListener("visibilitychange", () => {
        if (document.hidden && frame) {
          cancelAnimationFrame(frame);
          frame = 0;
          previousTime = 0;
        } else start();
      });
      start();
    }
  }
}

if (false && avatarStage && avatarCanvas && avatarStatus) {
  const THREE = window.THREE;
  const setAvatarStatus = (message) => {
    avatarStatus.hidden = false;
    avatarStatus.textContent = message;
    console.error(message);
  };

  if (!THREE) {
    setAvatarStatus("The 3D character could not load. Check your connection and reload the page.");
  } else {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: avatarCanvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch (error) {
      setAvatarStatus("This browser could not start the 3D character renderer.");
      console.error(error);
    }

    if (renderer) {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(35, 1, .1, 80);
      camera.position.set(4.6, 3.75, 10.4);
      camera.lookAt(.15, 2.25, 0);

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(avatarStage.clientWidth, avatarStage.clientHeight, false);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      renderer.shadowMap.enabled = window.innerWidth > 600;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x18202d, 1.8);
      const keyLight = new THREE.DirectionalLight(0xffe6d3, 2.8);
      keyLight.position.set(-4, 7, 6);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -5;
      keyLight.shadow.camera.right = 5;
      keyLight.shadow.camera.top = 7;
      keyLight.shadow.camera.bottom = -2;
      const rimLight = new THREE.PointLight(0x9c84ff, 2.2, 12, 2);
      rimLight.position.set(-3.2, 4.1, -1.7);
      scene.add(hemisphereLight, keyLight, rimLight);

      const makeMaterial = (color, roughness, metalness) => new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
      });
      const makeDeskMaterial = (color, roughness, metalness) => {
        const material = new THREE.MeshStandardMaterial({
          color,
          roughness,
          metalness,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        deskMaterials.push(material);
        return material;
      };
      const setMesh = (parent, geometry, material, position) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(position[0], position[1], position[2]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
      };
      const smoothstep = (value) => {
        const amount = Math.max(0, Math.min(1, value));
        return amount * amount * (3 - 2 * amount);
      };
      const lerp = (from, to, amount) => from + (to - from) * amount;
      const deskMaterials = [];
      const character = new THREE.Group();
      character.position.set(-.35, 0, -.2);
      scene.add(character);

      const hoodieMaterial = makeMaterial("#4a4876", .78, .02);
      const hoodieLightMaterial = makeMaterial("#7973ac", .72, .03);
      const hoodieShadowMaterial = makeMaterial("#24253f", .84, 0);
      const accentMaterial = makeMaterial("#66e4eb", .42, .12);
      const jeansMaterial = makeMaterial("#344f78", .83, .02);
      const denimShadeMaterial = makeMaterial("#263a5d", .88, .01);
      const stitchMaterial = makeMaterial("#91a9cf", .63, .02);
      const skinMaterial = makeMaterial("#d79570", .7, 0);
      const hairMaterial = makeMaterial("#171318", .31, .06);
      const hairHighlightMaterial = makeMaterial("#30242a", .38, .08);
      const sneakerMaterial = makeMaterial("#e9e9ef", .48, .02);
      const sneakerSoleMaterial = makeMaterial("#c4c8d3", .72, 0);
      const sneakerAccentMaterial = makeMaterial("#66e4eb", .5, .04);

      const shadowMaterial = new THREE.MeshBasicMaterial({
        color: 0x02040a,
        transparent: true,
        opacity: .46,
        depthWrite: false,
      });
      const characterShadow = new THREE.Mesh(new THREE.CircleGeometry(1.75, 48), shadowMaterial);
      characterShadow.rotation.x = -Math.PI / 2;
      characterShadow.position.set(-.35, .015, -.1);
      characterShadow.scale.set(1.25, .48, 1);
      scene.add(characterShadow);

      const torsoRig = new THREE.Group();
      torsoRig.position.y = 1.72;
      character.add(torsoRig);
      const hoodieBody = setMesh(
        torsoRig,
        new THREE.CapsuleGeometry(.56, .54, 6, 18),
        hoodieMaterial,
        [0, .79, 0],
      );
      hoodieBody.scale.set(1.06, 1, .72);

      const hood = setMesh(
        torsoRig,
        new THREE.SphereGeometry(.59, 24, 18),
        hoodieShadowMaterial,
        [0, 1.82, -.24],
      );
      hood.scale.set(1.04, .8, .62);
      const hoodRim = new THREE.Mesh(
        new THREE.TorusGeometry(.39, .045, 10, 32, Math.PI),
        hoodieLightMaterial,
      );
      hoodRim.position.set(0, 1.72, .18);
      hoodRim.rotation.z = Math.PI;
      torsoRig.add(hoodRim);

      const neck = setMesh(
        torsoRig,
        new THREE.CylinderGeometry(.2, .23, .36, 20),
        skinMaterial,
        [0, 1.63, 0],
      );
      neck.castShadow = true;

      const kangarooPocket = setMesh(
        torsoRig,
        new THREE.CapsuleGeometry(.23, .27, 4, 12),
        hoodieShadowMaterial,
        [0, .43, .39],
      );
      kangarooPocket.scale.set(1.55, .8, .22);
      const pocketLip = setMesh(
        torsoRig,
        new THREE.BoxGeometry(.61, .035, .035),
        hoodieLightMaterial,
        [0, .69, .47],
      );

      const drawstrings = [];
      const drawstringEnds = [];
      for (const side of [-1, 1]) {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * .075, 1.48, .43),
          new THREE.Vector3(side * .09, 1.23, .47),
          new THREE.Vector3(side * .13, 1.03, .47),
        ]);
        const stringMesh = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 14, .018, 6, false),
          accentMaterial,
        );
        torsoRig.add(stringMesh);
        drawstrings.push(stringMesh);
        drawstringEnds.push(setMesh(
          torsoRig,
          new THREE.SphereGeometry(.035, 10, 8),
          accentMaterial,
          [side * .13, 1.02, .47],
        ));
      }

      const headRig = new THREE.Group();
      headRig.position.set(0, 1.92, .015);
      torsoRig.add(headRig);
      const head = setMesh(
        headRig,
        new THREE.SphereGeometry(.62, 32, 24),
        skinMaterial,
        [0, 0, 0],
      );
      head.scale.set(.9, 1, .72);

      const hairCap = setMesh(
        headRig,
        new THREE.SphereGeometry(.61, 26, 18),
        hairMaterial,
        [0, .28, -.24],
      );
      hairCap.scale.set(.88, .55, .72);
      const curlGeometry = new THREE.SphereGeometry(.065, 14, 11);
      for (let index = 0; index < 15; index += 1) {
        const angle = -Math.PI * .72 + index / 14 * Math.PI * 1.44;
        const curl = setMesh(
          headRig,
          curlGeometry,
          index % 4 === 0 ? hairHighlightMaterial : hairMaterial,
          [
            Math.sin(angle) * .54,
            .32 + Math.max(0, Math.cos(angle)) * .18,
            -.05 + Math.max(0, Math.cos(angle)) * .08,
          ],
        );
        curl.scale.set(
          .68 + (index % 3) * .08,
          .72 + (index % 4) * .06,
          .7 + (index % 2) * .1,
        );
      }

      const eyeWhiteMaterial = makeMaterial("#f7f3ed", .55, 0);
      const eyeMaterial = makeMaterial("#17202a", .35, .04);
      const browMaterial = makeMaterial("#25191a", .62, 0);
      const lipMaterial = makeMaterial("#9b5b62", .68, 0);
      const earMaterial = makeMaterial("#c88965", .72, 0);
      const pupilRigs = [];

      for (const side of [-1, 1]) {
        const ear = setMesh(
          headRig,
          new THREE.SphereGeometry(.105, 14, 10),
          earMaterial,
          [side * .53, -.04, .01],
        );
        ear.scale.set(.72, 1, .42);

        const eyebrow = setMesh(
          headRig,
          new THREE.CapsuleGeometry(.025, .18, 3, 8),
          browMaterial,
          [side * .205, .19, .535],
        );
        eyebrow.rotation.z = side * -.12;

        const eye = setMesh(
          headRig,
          new THREE.SphereGeometry(.075, 16, 12),
          eyeWhiteMaterial,
          [side * .205, .075, .545],
        );
        eye.scale.set(1.25, .62, .32);
        const pupil = setMesh(
          headRig,
          new THREE.SphereGeometry(.026, 12, 9),
          eyeMaterial,
          [side * .205, .075, .565],
        );
        pupil.scale.set(.85, 1.15, .35);
        pupilRigs.push({ pupil, side });
      }

      const nose = setMesh(
        headRig,
        new THREE.SphereGeometry(.052, 12, 9),
        skinMaterial,
        [0, -.055, .59],
      );
      nose.scale.set(.72, 1.18, .5);

      const mouth = setMesh(
        headRig,
        new THREE.CapsuleGeometry(.018, .15, 3, 10),
        lipMaterial,
        [0, -.28, .55],
      );
      mouth.rotation.z = Math.PI / 2;
      mouth.scale.set(.9, 1, .28);

      const armRigs = [];
      const legRigs = [];
      for (const side of [-1, 1]) {
        const thigh = new THREE.Group();
        thigh.position.set(side * .3, 1.65, 0);
        character.add(thigh);
        const upperLeg = setMesh(
          thigh,
          new THREE.CapsuleGeometry(.22, .47, 5, 14),
          jeansMaterial,
          [0, -.41, 0],
        );
        upperLeg.scale.set(1, 1, .88);
        setMesh(
          thigh,
          new THREE.BoxGeometry(.31, .48, .035),
          denimShadeMaterial,
          [side * -.035, -.42, .193],
        );
        const seam = setMesh(
          thigh,
          new THREE.BoxGeometry(.018, .58, .018),
          stitchMaterial,
          [side * .12, -.39, .205],
        );

        const shin = new THREE.Group();
        shin.position.set(0, -.78, 0);
        thigh.add(shin);
        const lowerLeg = setMesh(
          shin,
          new THREE.CapsuleGeometry(.18, .56, 5, 14),
          jeansMaterial,
          [0, -.37, 0],
        );
        lowerLeg.scale.set(1, 1, .87);
        setMesh(
          shin,
          new THREE.BoxGeometry(.024, .62, .022),
          stitchMaterial,
          [side * .12, -.35, .157],
        );

        const sneaker = new THREE.Group();
        sneaker.position.set(0, -.77, .12);
        shin.add(sneaker);
        setMesh(sneaker, new THREE.BoxGeometry(.46, .1, .68), sneakerSoleMaterial, [0, -.06, .08]);
        setMesh(sneaker, new THREE.BoxGeometry(.42, .21, .58), sneakerMaterial, [0, .055, .045]);
        setMesh(sneaker, new THREE.SphereGeometry(.21, 16, 12), sneakerMaterial, [0, .035, .26]);
        setMesh(sneaker, new THREE.BoxGeometry(.3, .035, .035), sneakerAccentMaterial, [0, .17, .09]);
        for (let lace = 0; lace < 3; lace += 1) {
          setMesh(
            sneaker,
            new THREE.BoxGeometry(.24, .018, .026),
            sneakerSoleMaterial,
            [0, .18, -.03 + lace * .09],
          );
        }
        legRigs.push({ thigh, shin, seam });

        const shoulder = new THREE.Group();
        shoulder.position.set(side * .58, 1.36, .005);
        torsoRig.add(shoulder);
        const upperArm = setMesh(
          shoulder,
          new THREE.CapsuleGeometry(.19, .45, 5, 14),
          hoodieMaterial,
          [0, -.35, 0],
        );
        upperArm.rotation.z = side * -.08;
        const cuff = setMesh(
          shoulder,
          new THREE.CylinderGeometry(.17, .18, .15, 16),
          hoodieShadowMaterial,
          [0, -.69, 0],
        );

        const elbow = new THREE.Group();
        elbow.position.set(0, -.68, .035);
        shoulder.add(elbow);
        setMesh(
          elbow,
          new THREE.CapsuleGeometry(.155, .42, 5, 14),
          hoodieLightMaterial,
          [0, -.32, 0],
        );
        const wrist = new THREE.Group();
        wrist.position.set(0, -.64, .13);
        elbow.add(wrist);
        setMesh(wrist, new THREE.SphereGeometry(.145, 16, 12), skinMaterial, [0, -.015, .03]);
        for (let finger = 0; finger < 4; finger += 1) {
          const digit = setMesh(
            wrist,
            new THREE.CapsuleGeometry(.035, .12, 3, 8),
            skinMaterial,
            [-.09 + finger * .06, -.1, .13],
          );
          digit.rotation.x = -.3;
        }
        armRigs.push({ side, shoulder, elbow, wrist, cuff });
      }

      const deskGroup = new THREE.Group();
      deskGroup.position.set(.25, 0, .08);
      deskGroup.visible = false;
      scene.add(deskGroup);

      const chairMaterial = makeDeskMaterial("#202a3a", .58, .2);
      const chairAccentMaterial = makeDeskMaterial("#313e54", .62, .16);
      const deskWoodMaterial = makeDeskMaterial("#241e24", .56, .1);
      const deskEdgeMaterial = makeDeskMaterial("#384357", .45, .34);
      const monitorFrameMaterial = makeDeskMaterial("#111721", .36, .22);
      const keyboardBaseMaterial = makeDeskMaterial("#151a25", .42, .28);
      const mouseMaterial = makeDeskMaterial("#252b37", .4, .18);
      const chair = new THREE.Group();
      chair.position.set(-.1, 0, -.45);
      deskGroup.add(chair);
      setMesh(chair, new THREE.BoxGeometry(.92, .17, .82), chairMaterial, [0, 1.61, 0]);
      const chairBack = setMesh(chair, new THREE.BoxGeometry(.88, 1.08, .17), chairMaterial, [0, 2.29, -.36]);
      chairBack.rotation.x = -.08;
      setMesh(chair, new THREE.BoxGeometry(.78, .15, .12), chairAccentMaterial, [0, 1.77, -.28]);
      for (const side of [-1, 1]) {
        setMesh(chair, new THREE.BoxGeometry(.12, .48, .12), chairAccentMaterial, [side * .47, 1.91, -.02]);
        setMesh(chair, new THREE.BoxGeometry(.3, .08, .48), chairMaterial, [side * .47, 2.16, .08]);
      }
      setMesh(chair, new THREE.CylinderGeometry(.075, .11, .68, 16), deskEdgeMaterial, [0, 1.15, 0]);
      setMesh(chair, new THREE.CylinderGeometry(.33, .38, .1, 20), chairMaterial, [0, .78, 0]);
      for (let spoke = 0; spoke < 5; spoke += 1) {
        const angle = spoke / 5 * Math.PI * 2;
        const leg = setMesh(
          chair,
          new THREE.BoxGeometry(.68, .075, .11),
          chairMaterial,
          [Math.cos(angle) * .28, .68, Math.sin(angle) * .28],
        );
        leg.rotation.y = -angle;
        const caster = setMesh(
          chair,
          new THREE.SphereGeometry(.09, 12, 10),
          deskEdgeMaterial,
          [Math.cos(angle) * .62, .59, Math.sin(angle) * .62],
        );
        caster.scale.set(1.25, .72, .72);
      }

      setMesh(deskGroup, new THREE.BoxGeometry(4.05, .16, 1.25), deskWoodMaterial, [.27, 2.22, .25]);
      setMesh(deskGroup, new THREE.BoxGeometry(4.08, .045, 1.27), deskEdgeMaterial, [.27, 2.31, .25]);
      for (const x of [-1.42, 1.96]) {
        for (const z of [-.22, .69]) {
          setMesh(deskGroup, new THREE.BoxGeometry(.12, 2.2, .12), deskEdgeMaterial, [x, 1.1, z]);
        }
      }
      setMesh(deskGroup, new THREE.BoxGeometry(1.28, .08, .45), deskWoodMaterial, [.42, 1.72, .08]);

      const monitor = new THREE.Group();
      monitor.position.set(1.12, 2.31, -.12);
      deskGroup.add(monitor);
      const monitorFrame = setMesh(monitor, new THREE.BoxGeometry(1.58, 1.04, .12), monitorFrameMaterial, [0, .83, 0]);
      const screenBacking = setMesh(monitor, new THREE.PlaneGeometry(1.42, .86), keyboardBaseMaterial, [0, .83, .067]);
      const screenCanvas = document.createElement("canvas");
      screenCanvas.width = 640;
      screenCanvas.height = 384;
      const screenContext = screenCanvas.getContext("2d");
      const screenTexture = new THREE.CanvasTexture(screenCanvas);
      screenTexture.colorSpace = THREE.SRGBColorSpace;
      const screenUiMaterial = new THREE.MeshBasicMaterial({
        map: screenTexture,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const screenUI = new THREE.Mesh(new THREE.PlaneGeometry(1.36, .81), screenUiMaterial);
      screenUI.position.set(0, .83, .076);
      monitor.add(screenUI);
      const monitorLogo = setMesh(monitor, new THREE.SphereGeometry(.028, 10, 8), accentMaterial, [0, .24, .068]);
      setMesh(monitor, new THREE.BoxGeometry(.13, .32, .09), monitorFrameMaterial, [0, .28, -.015]);
      setMesh(monitor, new THREE.BoxGeometry(.58, .055, .34), deskEdgeMaterial, [0, .06, .02]);
      const monitorGlowCanvas = document.createElement("canvas");
      monitorGlowCanvas.width = 128;
      monitorGlowCanvas.height = 128;
      const glowContext = monitorGlowCanvas.getContext("2d");
      const glowGradient = glowContext.createRadialGradient(64, 64, 3, 64, 64, 62);
      glowGradient.addColorStop(0, "rgba(255,255,255,.62)");
      glowGradient.addColorStop(.28, "rgba(255,255,255,.24)");
      glowGradient.addColorStop(1, "rgba(255,255,255,0)");
      glowContext.fillStyle = glowGradient;
      glowContext.fillRect(0, 0, 128, 128);
      const monitorGlowMaterial = new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(monitorGlowCanvas),
        color: 0x66e4eb,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const monitorGlow = new THREE.Sprite(monitorGlowMaterial);
      monitorGlow.position.set(1.12, 3.15, .18);
      monitorGlow.scale.set(3.4, 2.6, 1);
      scene.add(monitorGlow);
      const monitorLight = new THREE.PointLight(0x66e4eb, 0, 8, 2);
      monitorLight.position.set(1.12, 3.15, .5);
      scene.add(monitorLight);

      const keyboard = new THREE.Group();
      keyboard.position.set(-.25, 2.34, .68);
      deskGroup.add(keyboard);
      setMesh(keyboard, new THREE.BoxGeometry(1.34, .09, .48), keyboardBaseMaterial, [0, 0, 0]);
      const keyMeshes = [];
      const keyGeometry = new THREE.BoxGeometry(.085, .045, .072);
      const keyMaterials = [
        makeDeskMaterial("#8996aa", .42, .18),
        makeDeskMaterial("#c4c9d4", .4, .12),
      ];
      const keyAccentMaterial = makeDeskMaterial("#66e4eb", .38, .16);
      for (let row = 0; row < 4; row += 1) {
        const columns = row === 3 ? 9 : 13;
        for (let column = 0; column < columns; column += 1) {
          const x = (column - (columns - 1) / 2) * .095;
          const z = (row - 1.5) * .095;
          const isAccent = column === 0 || column === columns - 1 || (row === 3 && column === 4);
          const key = setMesh(
            keyboard,
            keyGeometry,
            isAccent ? keyAccentMaterial : keyMaterials[(row + column) % keyMaterials.length],
            [x, .068, z],
          );
          keyMeshes.push({ mesh: key, phase: row * .8 + column * .37 });
        }
      }
      const keyboardLight = setMesh(
        keyboard,
        new THREE.BoxGeometry(1.13, .025, .025),
        accentMaterial,
        [0, .04, .24],
      );
      keyboardLight.material = makeDeskMaterial("#66e4eb", .4, .2);
      const mouseGroup = new THREE.Group();
      mouseGroup.position.set(1.12, 2.39, .68);
      deskGroup.add(mouseGroup);
      setMesh(mouseGroup, new THREE.SphereGeometry(.15, 18, 14), mouseMaterial, [0, .03, 0]).scale.set(.8, .42, 1.25);
      setMesh(mouseGroup, new THREE.BoxGeometry(.018, .012, .12), accentMaterial, [0, .086, -.015]);

      const codeColors = { accent: "#66e4eb", primary: "#9c84ff", text: "#f3f1ff", bg: "#090b14" };
      const drawScreenUI = (frame) => {
        if (!screenContext) return;
        const width = screenCanvas.width;
        const height = screenCanvas.height;
        screenContext.clearRect(0, 0, width, height);
        screenContext.fillStyle = "#07101c";
        screenContext.fillRect(0, 0, width, height);
        screenContext.fillStyle = "#111b2a";
        screenContext.fillRect(0, 0, width, 34);
        screenContext.fillStyle = codeColors.accent;
        screenContext.fillRect(15, 14, 7, 7);
        screenContext.fillStyle = "rgba(220,232,255,.72)";
        screenContext.font = "12px monospace";
        screenContext.fillText("neeraj.dev  /  workspace", 32, 22);
        screenContext.fillStyle = "rgba(120,145,176,.25)";
        screenContext.fillRect(0, 34, 96, height - 34);
        for (let row = 0; row < 13; row += 1) {
          screenContext.fillStyle = row % 3 === 0 ? codeColors.primary : "rgba(203,219,245,.56)";
          screenContext.fillRect(12, 52 + row * 22, 8, 5);
          screenContext.fillStyle = row % 4 === 0 ? codeColors.accent : "rgba(203,219,245,.5)";
          screenContext.fillRect(31, 52 + row * 22, 28 + (row * 17) % 42, 5);
          screenContext.fillStyle = "rgba(203,219,245,.32)";
          screenContext.fillRect(70, 52 + row * 22, 14 + (row * 11) % 26, 5);
        }
        for (let row = 0; row < 11; row += 1) {
          const lineY = 60 + row * 25;
          screenContext.fillStyle = "rgba(177,191,218,.26)";
          screenContext.fillText(String(row + 1).padStart(2, "0"), 112, lineY);
          screenContext.fillStyle = row % 3 === 0 ? codeColors.accent : row % 2 === 0 ? codeColors.primary : codeColors.text;
          screenContext.fillRect(148, lineY - 7, 32 + (row * 23) % 82, 6);
          screenContext.fillStyle = "rgba(210,222,244,.5)";
          screenContext.fillRect(193, lineY - 7, 45 + (row * 19) % 120, 6);
          screenContext.fillStyle = "rgba(117,194,209,.58)";
          screenContext.fillRect(276, lineY - 7, 24 + (row * 13) % 58, 6);
        }
        screenContext.fillStyle = `rgba(255,255,255,${.35 + Math.sin(frame * .35) * .3})`;
        screenContext.fillRect(150 + (frame % 9) * 13, height - 30, 2, 12);
        screenTexture.needsUpdate = true;
      };

      const readThemeColors = () => {
        const styles = getComputedStyle(document.documentElement);
        const read = (name, fallback) => styles.getPropertyValue(name).trim() || fallback;
        return {
          primary: read("--violet", "#9c84ff"),
          accent: read("--cyan", "#66e4eb"),
          background: read("--bg", "#090b14"),
          text: read("--text", "#f3f1ff"),
          hoodie: read("--avatar-shirt", "#4a4876"),
          hoodieLight: read("--avatar-shirt-light", "#7973ac"),
          hoodieShadow: read("--avatar-shirt-shadow", "#24253f"),
          mark: read("--avatar-mark", "#84dfe2"),
        };
      };
      let themeColors = readThemeColors();
      const updateAvatarTheme = () => {
        themeColors = readThemeColors();
        hoodieMaterial.color.set(themeColors.hoodie);
        hoodieMaterial.emissive.set(themeColors.primary);
        hoodieMaterial.emissiveIntensity = .065;
        hoodieLightMaterial.color.set(themeColors.hoodieLight);
        hoodieShadowMaterial.color.set(themeColors.hoodieShadow);
        accentMaterial.color.set(themeColors.mark);
        sneakerAccentMaterial.color.set(themeColors.accent);
        stitchMaterial.color.set(themeColors.accent);
        rimLight.color.set(themeColors.primary);
        monitorLight.color.set(themeColors.accent);
        monitorGlowMaterial.color.set(themeColors.accent);
        hemisphereLight.color.set(themeColors.text);
        hemisphereLight.groundColor.set(themeColors.background);
        for (const material of keyMaterials) material.emissive.set(themeColors.primary);
        keyAccentMaterial.color.set(themeColors.accent);
        keyAccentMaterial.emissive.set(themeColors.accent);
        keyboardLight.material.color.set(themeColors.accent);
        keyboardLight.material.emissive.set(themeColors.accent);
        codeColors.accent = themeColors.accent;
        codeColors.primary = themeColors.primary;
        codeColors.text = themeColors.text;
        codeColors.bg = themeColors.background;
        drawScreenUI(0);
      };
      updateAvatarTheme();

      const resizeAvatar = () => {
        const width = Math.max(avatarStage.clientWidth, 1);
        const height = Math.max(avatarStage.clientHeight, 1);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth <= 560 ? 1.15 : 1.5));
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.shadowMap.enabled = window.innerWidth > 600;
      };
      if ("ResizeObserver" in window) {
        new ResizeObserver(resizeAvatar).observe(avatarStage);
      } else {
        window.addEventListener("resize", resizeAvatar, { passive: true });
      }
      resizeAvatar();

      let targetScroll = 0;
      let easedScroll = 0;
      let pointerX = 0;
      let pointerY = 0;
      let animationFrame = 0;
      let lastScreenFrame = -1;
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
      const getScrollProgress = () => Math.min(
        window.scrollY / Math.max(document.documentElement.scrollHeight - window.innerHeight, 1),
        1,
      );
      const updateScrollTarget = () => {
        targetScroll = getScrollProgress();
        if (progressBar) progressBar.style.setProperty("--progress", `${targetScroll}`);
      };
      targetScroll = getScrollProgress();
      easedScroll = targetScroll;
      window.addEventListener("scroll", updateScrollTarget, { passive: true });
      window.addEventListener("resize", updateScrollTarget, { passive: true });
      document.addEventListener("pointermove", (event) => {
        pointerX = event.clientX / Math.max(window.innerWidth, 1) - .5;
        pointerY = event.clientY / Math.max(window.innerHeight, 1) - .5;
      }, { passive: true });

      const themeObserver = new MutationObserver(updateAvatarTheme);
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });

      const animateAvatar = (time) => {
        animationFrame = 0;
        const deltaSeconds = Math.min(time / 1000, .05);
        const motion = reducedMotion.matches ? 0 : 1;
        easedScroll += (targetScroll - easedScroll) * (reducedMotion.matches ? .2 : .085);
        const seatProgress = smoothstep((easedScroll - .1) / .46);
        const deskProgress = smoothstep((easedScroll - .04) / .3);
        const idleTime = time / 1000;
        const breathe = Math.sin(idleTime * 2.1) * .012 * motion;
        const typing = Math.max(0, (seatProgress - .58) / .42);

        torsoRig.position.y = lerp(1.72, 1.58, seatProgress);
        torsoRig.rotation.x = lerp(.02, .16, seatProgress) + breathe * .45;
        torsoRig.scale.y = 1 + breathe;
        headRig.rotation.x = lerp(.015, -.12, seatProgress) + Math.sin(idleTime * 2.4) * .018 * motion;
        headRig.rotation.y = lerp(.08, -.03, seatProgress) + Math.sin(idleTime * 1.1) * .018 * motion;
        pupilRigs.forEach(({ pupil, side }) => {
          pupil.position.x = side * .205 + pointerX * .018;
          pupil.position.y = .075 - pointerY * .018;
        });
        character.rotation.y = .16 + pointerX * .12 + seatProgress * .08;
        character.position.y = Math.sin(idleTime * 1.7) * .018 * motion;
        character.position.z = lerp(-.2, -.32, seatProgress) + Math.sin(idleTime * .8) * .012 * motion;

        legRigs.forEach(({ thigh, shin }, index) => {
          const sidePhase = index * Math.PI;
          thigh.rotation.x = lerp(0, -1.28, seatProgress) + Math.sin(idleTime * 1.8 + sidePhase) * .008 * motion * seatProgress;
          shin.rotation.x = lerp(0, 1.02, seatProgress);
        });
        armRigs.forEach(({ side, shoulder, elbow, wrist }, index) => {
          const typePhase = idleTime * 12 + index * Math.PI;
          shoulder.rotation.x = lerp(0, -.94, seatProgress) + Math.sin(typePhase) * .035 * motion * typing;
          shoulder.rotation.z = lerp(0, -side * .33, seatProgress);
          elbow.rotation.x = lerp(0, -.56, seatProgress) + Math.cos(typePhase) * .045 * motion * typing;
          wrist.position.y = -.64 + Math.sin(typePhase * 1.65) * .035 * motion * typing;
          wrist.position.z = .13 + Math.cos(typePhase) * .025 * motion * typing;
        });

        deskGroup.visible = deskProgress > .005;
        deskMaterials.forEach((material) => {
          material.opacity = deskProgress;
        });
        screenUiMaterial.opacity = seatProgress;
        monitorGlowMaterial.opacity = seatProgress * .32;
        monitorLight.intensity = seatProgress * 8;
        hoodieMaterial.emissiveIntensity = .045 + seatProgress * .1;
        keyAccentMaterial.emissiveIntensity = .08 + seatProgress * 1.8;
        keyboardLight.material.emissiveIntensity = .1 + seatProgress * 1.7;
        keyMeshes.forEach(({ mesh, phase }) => {
          mesh.position.y = .068 + Math.max(0, Math.sin(idleTime * 15 + phase)) * .016 * typing;
        });
        if (Math.floor(time / 80) !== lastScreenFrame) {
          drawScreenUI(Math.floor(time / 80));
          lastScreenFrame = Math.floor(time / 80);
        }

        const horizontal = pointerX * 2;
        const vertical = pointerY * 2;
        const scrollAngle = easedScroll - .5;
        avatarStage.style.setProperty("--scroll-x", `${horizontal * 5}px`);
        avatarStage.style.setProperty("--scroll-y", `${Math.sin(easedScroll * Math.PI * 2) * 8 * motion}px`);
        avatarStage.style.setProperty("--scroll-rotate-x", `${scrollAngle * -5 * motion + vertical * 1.5}deg`);
        avatarStage.style.setProperty("--scroll-rotate-y", `${scrollAngle * 8 * motion + horizontal * 2}deg`);
        renderer.render(scene, camera);
        avatarCanvas.classList.add("is-ready");
        if (!document.hidden) animationFrame = window.requestAnimationFrame(animateAvatar);
      };
      const startAvatarAnimation = () => {
        if (!document.hidden && !animationFrame) animationFrame = window.requestAnimationFrame(animateAvatar);
      };
      document.addEventListener("visibilitychange", () => {
        if (document.hidden && animationFrame) {
          window.cancelAnimationFrame(animationFrame);
          animationFrame = 0;
        } else {
          startAvatarAnimation();
        }
      });
      reducedMotion.addEventListener("change", startAvatarAnimation);
      startAvatarAnimation();
    }
  }
}

if (false && avatarStage && avatarCanvas && avatarStatus) {
  const THREE = window.THREE;

  if (!THREE) {
    avatarStatus.hidden = false;
    avatarStatus.textContent = "The 3D character could not load. Please check your connection and reload.";
  } else {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: avatarCanvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch (error) {
      avatarStatus.hidden = false;
      avatarStatus.textContent = "This browser could not start the 3D character.";
      console.error(error);
    }

    if (renderer) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = window.innerWidth > 600;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(31, 1, .1, 80);
      camera.position.set(5.1, 3.45, 10.2);
      camera.lookAt(.35, 2.05, 0);

      const hemisphere = new THREE.HemisphereLight(0xfff7ed, 0x151828, 1.9);
      const keyLight = new THREE.DirectionalLight(0xffe2c7, 3.1);
      keyLight.position.set(-4.2, 7.5, 6);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -5;
      keyLight.shadow.camera.right = 5;
      keyLight.shadow.camera.top = 6;
      keyLight.shadow.camera.bottom = -2;
      const rimLight = new THREE.PointLight(0x9c84ff, 2.4, 12, 2);
      rimLight.position.set(-3.5, 4.4, -1.8);
      const monitorLight = new THREE.PointLight(0x66e4eb, 0, 8, 2);
      monitorLight.position.set(.95, 3.05, .9);
      scene.add(hemisphere, keyLight, rimLight, monitorLight);

      const standard = (color, roughness = .68, metalness = .03) =>
        new THREE.MeshStandardMaterial({ color, roughness, metalness });
      const soft = (color) => standard(color, .82, 0);

      const skin = soft("#9a5b3b");
      const skinLight = soft("#b87350");
      const hair = soft("#24191a");
      const hairLight = soft("#3a2926");
      const hoodie = standard("#30313a", .76, .02);
      const hoodieLight = standard("#4a4b58", .72, .03);
      const hoodieShadow = standard("#202129", .82, .01);
      const jeans = standard("#24374f", .84, .02);
      const jeansLight = standard("#3a506d", .82, .02);
      const stitch = standard("#89a1c0", .68, .02);
      const white = standard("#edf0f3", .46, .08);
      const sole = standard("#bfc5ca", .62, .04);
      const dark = standard("#17191f", .5, .12);
      const wood = standard("#9a6745", .68, .03);
      const woodDark = standard("#5f3f2d", .72, .03);
      const metal = standard("#1d2530", .38, .65);
      const accent = standard("#66e4eb", .42, .18);
      const accentSoft = standard("#66e4eb", .72, .03);

      const setMesh = (parent, geometry, material, position = [0, 0, 0]) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(...position);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
      };
      const smoothstep = (value) => {
        const amount = Math.max(0, Math.min(1, value));
        return amount * amount * (3 - 2 * amount);
      };
      const lerp = (a, b, t) => a + (b - a) * t;

      const shadow = new THREE.Mesh(
        new THREE.CircleGeometry(1.65, 48),
        new THREE.MeshBasicMaterial({ color: 0x020308, transparent: true, opacity: .38, depthWrite: false }),
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = .012;
      shadow.scale.set(1.18, .48, 1);
      scene.add(shadow);

      const character = new THREE.Group();
      scene.add(character);

      const pelvis = new THREE.Group();
      pelvis.position.y = 1.35;
      character.add(pelvis);
      setMesh(pelvis, new THREE.CapsuleGeometry(.38, .28, 6, 18), jeans, [0, -.02, 0]).scale.set(1.18, .72, .72);

      const torso = new THREE.Group();
      torso.position.set(0, 1.38, 0);
      character.add(torso);
      const chest = setMesh(torso, new THREE.CapsuleGeometry(.56, .55, 8, 20), hoodie, [0, .58, 0]);
      chest.scale.set(1.02, 1, .68);
      setMesh(torso, new THREE.SphereGeometry(.58, 24, 18), hoodieShadow, [0, 1.08, -.16]).scale.set(1.02, .82, .62);

      const collar = setMesh(torso, new THREE.TorusGeometry(.34, .055, 10, 32), hoodieLight, [0, 1.18, .08]);
      collar.rotation.x = Math.PI / 2;
      setMesh(torso, new THREE.CapsuleGeometry(.22, .28, 5, 12), hoodieShadow, [0, .25, .39]).scale.set(1.48, .72, .18);

      const neck = setMesh(torso, new THREE.CylinderGeometry(.18, .21, .34, 20), skin, [0, 1.28, 0]);
      neck.castShadow = true;

      const head = new THREE.Group();
      head.position.set(0, 1.72, .02);
      torso.add(head);
      const face = setMesh(head, new THREE.SphereGeometry(.54, 32, 24), skin, [0, 0, 0]);
      face.scale.set(.92, 1.02, .78);

      for (const side of [-1, 1]) {
        setMesh(head, new THREE.SphereGeometry(.095, 16, 12), skinLight, [side * .49, -.02, .02]).scale.set(.7, 1, .42);
      }

      const hairCap = setMesh(head, new THREE.SphereGeometry(.53, 28, 18), hair, [0, .31, -.12]);
      hairCap.scale.set(.92, .58, .72);
      const curlGeometry = new THREE.SphereGeometry(.065, 14, 10);
      for (let i = 0; i < 18; i += 1) {
        const angle = -.95 + i / 17 * 1.9;
        setMesh(
          head,
          curlGeometry,
          i % 5 === 0 ? hairLight : hair,
          [Math.sin(angle) * .47, .42 + Math.max(0, Math.cos(angle)) * .12, .08 + Math.cos(angle) * .04],
        ).scale.set(.82, .68, .72);
      }

      const pupilData = [];
      const browMaterial = soft("#2b1d1d");
      for (const side of [-1, 1]) {
        setMesh(head, new THREE.CapsuleGeometry(.022, .17, 3, 8), browMaterial, [side * .19, .19, .49]).rotation.z = side * -.08;
        const sclera = setMesh(head, new THREE.SphereGeometry(.075, 16, 12), white, [side * .19, .06, .49]);
        sclera.scale.set(1.28, .68, .28);
        const pupil = setMesh(head, new THREE.SphereGeometry(.027, 12, 9), dark, [side * .19, .06, .52]);
        pupil.scale.set(.82, 1.12, .32);
        pupilData.push(pupil);
      }

      const nose = setMesh(head, new THREE.SphereGeometry(.052, 14, 10), skinLight, [0, -.06, .54]);
      nose.scale.set(.74, 1.12, .55);

      const smile = setMesh(head, new THREE.TorusGeometry(.145, .018, 8, 24, Math.PI), soft("#6f3638"), [0, -.29, .49]);
      smile.rotation.z = Math.PI;
      smile.rotation.x = .08;
      setMesh(head, new THREE.SphereGeometry(.105, 12, 8), soft("#8e4a3f"), [0, -.27, .48]).scale.set(1.15, .22, .12);

      const cap = new THREE.Group();
      cap.position.set(0, .45, -.02);
      cap.rotation.x = -.06;
      head.add(cap);
      setMesh(cap, new THREE.SphereGeometry(.57, 28, 18), white, [0, .08, -.05]).scale.set(.98, .48, .82);
      setMesh(cap, new THREE.BoxGeometry(.72, .045, .34), dark, [0, -.01, .48]).rotation.x = -.13;
      setMesh(cap, new THREE.BoxGeometry(.18, .025, .025), accent, [0, .02, .67]);

      const leftLeg = new THREE.Group();
      const rightLeg = new THREE.Group();
      const legRigs = [];
      for (const side of [-1, 1]) {
        const thigh = new THREE.Group();
        thigh.position.set(side * .28, 1.45, 0);
        character.add(thigh);
        setMesh(thigh, new THREE.CapsuleGeometry(.21, .42, 6, 14), jeans, [0, -.38, 0]).scale.set(1, 1, .82);
        setMesh(thigh, new THREE.BoxGeometry(.016, .54, .018), stitch, [side * .14, -.36, .18]);

        const knee = new THREE.Group();
        knee.position.set(0, -.72, 0);
        thigh.add(knee);
        setMesh(knee, new THREE.SphereGeometry(.18, 16, 12), jeansLight, [0, 0, .03]).scale.set(.9, .72, .72);
        const lowerLeg = setMesh(knee, new THREE.CapsuleGeometry(.17, .42, 6, 14), jeans, [0, -.38, 0]);
        lowerLeg.scale.set(1, 1, .82);
        setMesh(knee, new THREE.BoxGeometry(.018, .5, .018), stitch, [side * .115, -.35, .15]);

        const sneaker = new THREE.Group();
        sneaker.position.set(0, -.78, .06);
        knee.add(sneaker);
        setMesh(sneaker, new THREE.BoxGeometry(.43, .1, .66), sole, [0, -.02, .09]);
        const upperShoe = setMesh(sneaker, new THREE.BoxGeometry(.39, .21, .58), white, [0, .09, .04]);
        upperShoe.geometry = new THREE.CapsuleGeometry(.195, .22, 5, 12);
        upperShoe.scale.set(1, .75, 1.15);
        setMesh(sneaker, new THREE.BoxGeometry(.28, .018, .028), accent, [0, .205, .06]);
        for (let lace = 0; lace < 3; lace += 1) {
          setMesh(sneaker, new THREE.BoxGeometry(.21, .018, .024), sole, [0, .19, -.03 + lace * .09]);
        }
        legRigs.push({ side, thigh, knee, sneaker, lowerLeg });
      }

      const armRigs = [];
      for (const side of [-1, 1]) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * .58, 2.05, .02);
        character.add(shoulder);
        setMesh(shoulder, new THREE.SphereGeometry(.22, 16, 12), hoodie, [0, 0, 0]).scale.set(1, .9, .8);
        setMesh(shoulder, new THREE.CapsuleGeometry(.17, .44, 6, 14), hoodie, [0, -.38, 0]).scale.set(1, 1, .82);

        const elbow = new THREE.Group();
        elbow.position.set(0, -.72, 0);
        shoulder.add(elbow);
        setMesh(elbow, new THREE.CapsuleGeometry(.15, .42, 6, 14), hoodieLight, [0, -.36, 0]).scale.set(1, 1, .82);
        setMesh(elbow, new THREE.CylinderGeometry(.16, .17, .13, 16), hoodieShadow, [0, -.7, 0]);

        const wrist = new THREE.Group();
        wrist.position.set(0, -.72, .03);
        elbow.add(wrist);
        setMesh(wrist, new THREE.SphereGeometry(.13, 16, 12), skin, [0, -.03, .03]).scale.set(.9, .9, .72);
        for (let finger = 0; finger < 4; finger += 1) {
          setMesh(wrist, new THREE.CapsuleGeometry(.028, .11, 3, 8), skinLight,
            [-.075 + finger * .05, -.11, .09]).rotation.x = -.15;
        }
        armRigs.push({ side, shoulder, elbow, wrist });
      }

      const desk = new THREE.Group();
      desk.position.set(.55, 0, .28);
      scene.add(desk);

      setMesh(desk, new THREE.BoxGeometry(3.7, .12, 1.18), white, [.2, 2.18, .18]);
      setMesh(desk, new THREE.BoxGeometry(3.72, .035, 1.2), dark, [.2, 2.255, .18]);
      for (const x of [-1.42, 1.82]) {
        for (const z of [-.18, .54]) {
          setMesh(desk, new THREE.BoxGeometry(.09, 2.12, .09), metal, [x, 1.06, z]);
        }
      }
      setMesh(desk, new THREE.BoxGeometry(3.34, .07, .08), metal, [.2, .48, -.18]);

      const chair = new THREE.Group();
      chair.position.set(-.65, 0, -.48);
      scene.add(chair);
      setMesh(chair, new THREE.BoxGeometry(.88, .14, .82), white, [0, 1.32, 0]);
      const chairBack = setMesh(chair, new THREE.BoxGeometry(.82, 1.08, .13), white, [0, 1.9, -.38]);
      chairBack.rotation.x = -.1;
      setMesh(chair, new THREE.BoxGeometry(.72, .12, .12), accentSoft, [0, 1.49, -.28]);
      for (const side of [-1, 1]) {
        setMesh(chair, new THREE.BoxGeometry(.09, .78, .09), woodDark, [side * .38, .68, -.02]).rotation.z = side * -.12;
        setMesh(chair, new THREE.BoxGeometry(.08, .82, .08), woodDark, [side * .38, .68, .34]).rotation.z = side * -.12;
      }

      const monitor = new THREE.Group();
      monitor.position.set(.95, 2.27, .02);
      desk.add(monitor);
      const monitorBack = setMesh(monitor, new THREE.BoxGeometry(1.52, 1.02, .11), dark, [0, .58, -.06]);
      monitorBack.rotation.y = -.05;
      const screenCanvas = document.createElement("canvas");
      screenCanvas.width = 640;
      screenCanvas.height = 384;
      const screenContext = screenCanvas.getContext("2d");
      const screenTexture = new THREE.CanvasTexture(screenCanvas);
      screenTexture.colorSpace = THREE.SRGBColorSpace;
      const screenMaterial = new THREE.MeshBasicMaterial({ map: screenTexture, transparent: true, opacity: 0 });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.38, .86), screenMaterial);
      screen.position.set(0, .58, .012);
      monitor.add(screen);
      setMesh(monitor, new THREE.BoxGeometry(.12, .38, .09), dark, [0, -.16, -.02]);
      setMesh(monitor, new THREE.BoxGeometry(.58, .055, .34), dark, [0, -.38, .02]);

      const keyboard = new THREE.Group();
      keyboard.position.set(.05, 2.34, .68);
      desk.add(keyboard);
      setMesh(keyboard, new THREE.BoxGeometry(1.28, .07, .44), dark, [0, 0, 0]);
      const keyMeshes = [];
      const keyGeometry = new THREE.BoxGeometry(.078, .035, .065);
      for (let row = 0; row < 4; row += 1) {
        const count = row === 3 ? 8 : 12;
        for (let col = 0; col < count; col += 1) {
          const key = setMesh(
            keyboard,
            keyGeometry,
            (row + col) % 7 === 0 ? accentSoft : white,
            [(col - (count - 1) / 2) * .095, .055, (row - 1.5) * .088],
          );
          keyMeshes.push({ mesh: key, phase: row * .8 + col * .31 });
        }
      }

      const mouse = new THREE.Group();
      mouse.position.set(1.12, 2.37, .68);
      desk.add(mouse);
      setMesh(mouse, new THREE.SphereGeometry(.14, 18, 12), dark, [0, .03, 0]).scale.set(.82, .44, 1.2);
      setMesh(mouse, new THREE.BoxGeometry(.012, .012, .1), accent, [0, .1, -.02]);

      const glowCanvas = document.createElement("canvas");
      glowCanvas.width = 128;
      glowCanvas.height = 128;
      const glowContext = glowCanvas.getContext("2d");
      const glowGradient = glowContext.createRadialGradient(64, 64, 2, 64, 64, 62);
      glowGradient.addColorStop(0, "rgba(255,255,255,.65)");
      glowGradient.addColorStop(.28, "rgba(255,255,255,.25)");
      glowGradient.addColorStop(1, "rgba(255,255,255,0)");
      glowContext.fillStyle = glowGradient;
      glowContext.fillRect(0, 0, 128, 128);
      const glowMaterial = new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(glowCanvas),
        color: 0x66e4eb,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const monitorGlow = new THREE.Sprite(glowMaterial);
      monitorGlow.position.set(.95, 2.9, .8);
      monitorGlow.scale.set(3.2, 2.4, 1);
      scene.add(monitorGlow);

      const floorGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: new THREE.CanvasTexture(glowCanvas),
          color: 0x66e4eb,
          transparent: true,
          opacity: .16,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      floorGlow.position.set(.05, .02, .1);
      floorGlow.scale.set(5.8, 2.2, 1);
      floorGlow.rotation.x = -Math.PI / 2;
      scene.add(floorGlow);

      const drawScreen = (time, accentHex) => {
        if (!screenContext) return;
        const w = screenCanvas.width;
        const h = screenCanvas.height;
        screenContext.fillStyle = "#080e18";
        screenContext.fillRect(0, 0, w, h);
        screenContext.fillStyle = "#111a27";
        screenContext.fillRect(0, 0, w, 34);
        screenContext.fillStyle = accentHex;
        screenContext.fillRect(14, 13, 8, 8);
        screenContext.fillStyle = "rgba(225,232,245,.72)";
        screenContext.font = "12px monospace";
        screenContext.fillText("neeraj.dev / portfolio", 34, 23);
        for (let row = 0; row < 10; row += 1) {
          const y = 60 + row * 29;
          screenContext.fillStyle = "rgba(174,193,220,.28)";
          screenContext.fillRect(24, y - 6, 44, 5);
          screenContext.fillStyle = row % 3 === 0 ? accentHex : "rgba(220,228,244,.62)";
          screenContext.fillRect(82, y - 7, 70 + (row * 23) % 105, 7);
          screenContext.fillStyle = "rgba(120,140,170,.38)";
          screenContext.fillRect(160 + (row * 17) % 55, y - 7, 70 + (row * 11) % 80, 7);
        }
        screenContext.fillStyle = `rgba(255,255,255,${.45 + Math.sin(time * .003) * .25})`;
        screenContext.fillRect(84 + (Math.floor(time / 180) % 9) * 14, h - 34, 2, 13);
        screenTexture.needsUpdate = true;
      };

      const readTheme = () => {
        const css = getComputedStyle(document.documentElement);
        const read = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
        return {
          primary: read("--violet", "#9c84ff"),
          accent: read("--cyan", "#66e4eb"),
          text: read("--text", "#f3f1ff"),
          background: read("--bg", "#090b14"),
          hoodie: read("--avatar-shirt", "#30313a"),
          hoodieLight: read("--avatar-shirt-light", "#4a4b58"),
          hoodieShadow: read("--avatar-shirt-shadow", "#202129"),
          mark: read("--avatar-mark", "#66e4eb"),
        };
      };
      let theme = readTheme();
      const updateTheme = () => {
        theme = readTheme();
        hoodie.color.set(theme.hoodie);
        hoodieLight.color.set(theme.hoodieLight);
        hoodieShadow.color.set(theme.hoodieShadow);
        accent.color.set(theme.mark);
        accentSoft.color.set(theme.accent);
        rimLight.color.set(theme.primary);
        monitorLight.color.set(theme.accent);
        glowMaterial.color.set(theme.accent);
        floorGlow.material.color.set(theme.accent);
        hemisphere.color.set(theme.text);
        hemisphere.groundColor.set(theme.background);
        drawScreen(performance.now(), theme.accent);
      };
      updateTheme();
      new MutationObserver(updateTheme).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });

      const resize = () => {
        const width = Math.max(avatarStage.clientWidth, 1);
        const height = Math.max(avatarStage.clientHeight, 1);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth <= 560 ? 1.15 : 1.5));
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.shadowMap.enabled = window.innerWidth > 600;
      };
      if ("ResizeObserver" in window) new ResizeObserver(resize).observe(avatarStage);
      else window.addEventListener("resize", resize, { passive: true });
      resize();

      let targetScroll = 0;
      let easedScroll = 0;
      let pointerX = 0;
      let pointerY = 0;
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
      const getScroll = () => Math.min(window.scrollY / Math.max(document.documentElement.scrollHeight - window.innerHeight, 1), 1);
      const updateScroll = () => { targetScroll = getScroll(); };
      targetScroll = getScroll();
      easedScroll = targetScroll;
      window.addEventListener("scroll", updateScroll, { passive: true });
      window.addEventListener("resize", updateScroll, { passive: true });
      document.addEventListener("pointermove", (event) => {
        pointerX = event.clientX / Math.max(window.innerWidth, 1) - .5;
        pointerY = event.clientY / Math.max(window.innerHeight, 1) - .5;
      }, { passive: true });

      let frame = 0;
      let lastScreenDraw = 0;
      const animate = (time) => {
        frame = 0;
        const motion = reducedMotion.matches ? 0 : 1;
        easedScroll += (targetScroll - easedScroll) * (reducedMotion.matches ? .32 : .075);
        const walk = smoothstep((easedScroll - .25) / .35);
        const sit = smoothstep((easedScroll - .60) / .40);
        const walking = walk * (1 - sit);
        const idleTime = time / 1000;
        const breathe = Math.sin(idleTime * 2.05) * .012 * motion;

        character.position.x = lerp(2.65, -.48, walk);
        character.position.y = Math.sin(idleTime * 1.7) * .018 * motion * (1 - sit) + (sit * -.02);
        character.position.z = lerp(.05, -.18, sit);
        character.rotation.y = lerp(.32, -.12, walk) + lerp(0, -.18, sit) + pointerX * .08;

        torso.position.y = lerp(1.38, 1.18, sit);
        torso.rotation.x = lerp(.015, .11, sit) + breathe * .45;
        torso.scale.y = 1 + breathe;
        head.rotation.x = lerp(.02, -.08, sit) + Math.sin(idleTime * 1.8) * .012 * motion;
        head.rotation.y = lerp(.02, -.05, sit) + pointerX * .16;

        pupilData.forEach((pupil) => {
          pupil.position.x = lerp(pupil.position.x > 0 ? .19 : -.19, pupil.position.x > 0 ? .19 + pointerX * .025 : -.19 + pointerX * .025, .3);
          pupil.position.y = .06 - pointerY * .018;
        });

        const walkCycle = idleTime * 7.2 * motion * walking;
        legRigs.forEach(({ side, thigh, knee, sneaker, lowerLeg }, index) => {
          const phase = walkCycle + index * Math.PI;
          thigh.rotation.x = lerp(0, -1.42, sit) + Math.sin(phase) * .52 * walking;
          knee.rotation.x = lerp(0, 1.42, sit) - Math.sin(phase) * .1 * walking;
          sneaker.rotation.x = lerp(0, -.12, sit);
          thigh.position.y = lerp(1.45, 1.45, sit) + Math.abs(Math.sin(phase)) * .025 * walking;
          lowerLeg.position.y = lerp(-.38, -.68, sit);
          lowerLeg.scale.y = lerp(1, 1.45, sit);
          sneaker.position.y = lerp(-.78, -1.32, sit);
        });

        armRigs.forEach(({ side, shoulder, elbow, wrist }, index) => {
          const phase = walkCycle + (index ? 0 : Math.PI);
          shoulder.rotation.x = lerp(-.03, -.92, sit) + Math.sin(phase) * .42 * walking;
          shoulder.rotation.z = lerp(side * -.02, -side * .22, sit);
          elbow.rotation.x = lerp(-.05, -.48, sit) + Math.max(0, Math.sin(phase)) * .12 * walking;
          wrist.position.y = -.72 + Math.sin(idleTime * 11 + index * Math.PI) * .022 * sit * motion;
          wrist.position.z = .03 + Math.cos(idleTime * 11 + index * Math.PI) * .018 * sit * motion;
        });

        shadow.position.x = character.position.x;
        shadow.scale.set(1.18 - sit * .08, .48, 1);

        screenMaterial.opacity = sit;
        monitorBack.material = dark;
        monitorBack.material.color.set(theme.primary);
        monitorBack.material.emissive.set(theme.primary);
        monitorBack.material.emissiveIntensity = sit * .16;
        monitorLight.intensity = sit * 9;
        glowMaterial.opacity = sit * .38;
        floorGlow.material.opacity = .05 + sit * .14;
        hoodie.emissive.set(theme.primary);
        hoodie.emissiveIntensity = .02 + sit * .1;

        keyMeshes.forEach(({ mesh, phase }) => {
          mesh.position.y = .055 + Math.max(0, Math.sin(idleTime * 12 + phase)) * .018 * sit;
        });
        if (time - lastScreenDraw > 90) {
          drawScreen(time, theme.accent);
          lastScreenDraw = time;
        }

        avatarStage.style.setProperty("--scroll-x", `${pointerX * 4}px`);
        avatarStage.style.setProperty("--scroll-y", `${Math.sin(easedScroll * Math.PI * 2) * 5 * motion}px`);
        avatarStage.style.setProperty("--scroll-rotate-x", `${pointerY * 1.2 + (easedScroll - .5) * -2}deg`);
        avatarStage.style.setProperty("--scroll-rotate-y", `${pointerX * 2 + (easedScroll - .5) * 3}deg`);
        renderer.render(scene, camera);
        avatarCanvas.classList.add("is-ready");
        if (!document.hidden) frame = requestAnimationFrame(animate);
      };
      const startAnimation = () => {
        if (!document.hidden && !frame) frame = requestAnimationFrame(animate);
      };
      document.addEventListener("visibilitychange", () => {
        if (document.hidden && frame) {
          cancelAnimationFrame(frame);
          frame = 0;
        } else startAnimation();
      });
      startAnimation();
    }
  }
}

const typewriterText = document.querySelector(".hero-description");
if (typewriterText && "IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const textNodes = [];
  const walker = document.createTreeWalker(typewriterText, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) textNodes.push(walker.currentNode);

  textNodes.forEach((textNode) => {
    const fragment = document.createDocumentFragment();
    for (const character of textNode.textContent) {
      const span = document.createElement("span");
      span.className = "typewriter-character";
      span.textContent = character;
      fragment.append(span);
    }
    textNode.replaceWith(fragment);
  });

  const characters = Array.from(typewriterText.querySelectorAll(".typewriter-character"));
  let typingTimer;
  const resetTyping = () => {
    window.clearTimeout(typingTimer);
    characters.forEach((character) => character.classList.remove("is-typed"));
  };
  const startTyping = () => {
    resetTyping();
    let index = 0;
    const typeNext = () => {
      if (index >= characters.length) return;
      characters[index].classList.add("is-typed");
      index += 1;
      typingTimer = window.setTimeout(typeNext, 15);
    };
    typeNext();
  };
  const typewriterObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) startTyping();
      else resetTyping();
    });
  }, { threshold: .35 });
  typewriterObserver.observe(typewriterText);
}

if ("IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: .08, rootMargin: "0px 0px 8% 0px" });

  document.querySelectorAll(
    ".hero-copy, .hero-side-note, main h1, main h2, main h3, main p, " +
    ".section-kicker, .project-card, .about-copy, .skill-card, .timeline-item, " +
    ".resume-extra-card, .contact-content, .site-footer"
  ).forEach((element, index) => {
    element.classList.add("reveal");
    element.style.setProperty("--reveal-delay", `${(index % 4) * 45}ms`);
    revealObserver.observe(element);
  });
} else {
  document.querySelectorAll(".reveal").forEach((element) => element.classList.add("is-visible"));
}
