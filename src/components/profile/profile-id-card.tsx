"use client";

import { useRef, useState } from "react";
import { App, Avatar, Button, Popconfirm, Tag } from "antd";
import { CameraOutlined } from "@ant-design/icons";
import { removeAvatar, saveAvatar } from "@/lib/api/profile";
import { messages } from "@/lib/messages";
import { AvatarCropModal } from "./avatar-crop-modal";
import { initialOf } from "./format";
import { Panel } from "./panel";
import { announceAvatar, useMyAvatarUrl } from "./use-my-avatar";

const m = messages.profile;
const mp = m.photo;

const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp"];
/** What may be picked. What is uploaded is the cropped square, far smaller. */
const MAX_PICKED_BYTES = 5 * 1024 * 1024;

export interface IdCardFacts {
  displayName: string;
  position: string | null;
  employeeId: string | null;
  orgUnit: string | null;
  supervisor: string | null;
  /** Already formatted. */
  startWork: string | null;
  tenure: string | null;
  /** AUTH-04 — signed in, not yet placed in the org chart. */
  pending: boolean;
}

/**
 * The top of the profile: who this is, the picture they can change, and the
 * four facts the organisation keeps about where they sit.
 */
export function ProfileIdCard({
  facts,
  avatarVersion,
}: {
  readonly facts: IdCardFacts;
  /** The picture's version as the server read it; null = no picture. */
  readonly avatarVersion: string | null;
}) {
  const { message } = App.useApp();
  const fileInput = useRef<HTMLInputElement>(null);
  const pictureUrl = useMyAvatarUrl(avatarVersion);
  const [picked, setPicked] = useState<HTMLImageElement | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);

  function closeCrop() {
    if (picked) URL.revokeObjectURL(picked.src);
    setPicked(null);
    setSaveError(null);
  }

  function onPick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Cleared so picking the same file again still fires a change.
    event.target.value = "";
    if (!file) return;
    if (!PICTURE_TYPES.includes(file.type)) {
      return setPickError(mp.wrongType(file.name));
    }
    if (file.size > MAX_PICKED_BYTES) {
      return setPickError(mp.tooLarge((file.size / 1048576).toFixed(1)));
    }
    setPickError(null);
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => setPicked(image);
    image.onerror = () => {
      URL.revokeObjectURL(url);
      setPickError(mp.unreadable);
    };
    image.src = url;
  }

  async function save(picture: Blob) {
    setBusy("save");
    setSaveError(null);
    const result = await saveAvatar(picture);
    setBusy(null);
    if (!result.ok) return setSaveError(result.message);
    announceAvatar(result.data.updated_at);
    closeCrop();
    message.success(mp.changed);
  }

  async function remove() {
    setBusy("remove");
    const result = await removeAvatar();
    setBusy(null);
    if (!result.ok) return setPickError(result.message);
    setPickError(null);
    announceAvatar(null);
    message.success(mp.removed);
  }

  const stripCell = "min-w-0 bg-[var(--app-surface-sunken)] px-5 py-2.5 @max-lg:px-4 @max-lg:py-2";
  const stripLabel = "text-xs text-gray-600";
  const stripValue = "m-0 font-medium [overflow-wrap:anywhere]";

  return (
    <Panel className="overflow-hidden">
      <div className="flex items-center gap-5 p-5 @max-lg:items-start @max-lg:gap-3.5 @max-lg:p-4">
        <button
          type="button"
          aria-label={mp.changeLabel}
          className="group relative shrink-0 cursor-pointer rounded-full border-0 bg-transparent p-0"
          onClick={() => fileInput.current?.click()}
        >
          <Avatar
            size={{ xs: 72, sm: 104, md: 104, lg: 104, xl: 104, xxl: 104 }}
            src={pictureUrl}
            alt={mp.alt(facts.displayName)}
            className="border border-[var(--app-border)]! bg-[var(--app-primary-soft)]! font-semibold text-[var(--app-primary)]!"
          >
            {initialOf(facts.displayName)}
          </Avatar>
          <span
            aria-hidden
            className="absolute right-0 bottom-0 grid h-8 w-8 place-items-center rounded-full border border-[var(--app-border)] bg-[var(--app-surface)] text-gray-600 group-hover:border-[var(--app-primary)] group-hover:text-[var(--app-primary)] max-sm:-right-1 max-sm:-bottom-1 max-sm:h-7 max-sm:w-7"
          >
            <CameraOutlined />
          </span>
        </button>

        <div className="min-w-0 flex-1">
          <div className="text-[22px] leading-[1.35] font-semibold [overflow-wrap:anywhere] @max-lg:text-lg">
            {facts.displayName}
          </div>
          {facts.position && (
            <div className="text-gray-600">{facts.position}</div>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <Button size="small" onClick={() => fileInput.current?.click()}>
              {pictureUrl ? mp.change : mp.add}
            </Button>
            {pictureUrl && (
              <Popconfirm
                title={mp.removeConfirm}
                okText={mp.remove}
                cancelText={mp.cancel}
                okButtonProps={{ danger: true }}
                onConfirm={() => void remove()}
              >
                <Button size="small" type="text" danger loading={busy === "remove"}>
                  {mp.remove}
                </Button>
              </Popconfirm>
            )}
          </div>
          {pickError && (
            <div role="alert" className="mt-1 text-[13px] text-[var(--app-danger)]">
              {pickError}
            </div>
          )}
          <input
            ref={fileInput}
            type="file"
            accept={PICTURE_TYPES.join(",")}
            hidden
            onChange={onPick}
          />
        </div>
      </div>

      <dl className="m-0 grid grid-cols-2 gap-px border-t border-[var(--app-border-soft)] bg-[var(--app-border-soft)] @xl:grid-cols-4">
        <div className={stripCell}>
          <dt className={stripLabel}>{m.strip.employeeId}</dt>
          <dd className="m-0 text-base font-semibold tracking-[0.02em] tabular-nums">
            {facts.employeeId ?? m.none}
          </dd>
        </div>
        <div className={stripCell}>
          <dt className={stripLabel}>{m.strip.orgUnit}</dt>
          <dd className={stripValue}>
            {facts.pending ? (
              <Tag color="warning">{m.pendingTag}</Tag>
            ) : (
              (facts.orgUnit ?? m.none)
            )}
          </dd>
        </div>
        <div className={stripCell}>
          <dt className={stripLabel}>{m.strip.supervisor}</dt>
          <dd className={stripValue}>
            {facts.supervisor ?? (
              <span className="font-normal text-gray-500">{m.notSet}</span>
            )}
          </dd>
        </div>
        <div className={stripCell}>
          <dt className={stripLabel}>{m.strip.startWork}</dt>
          <dd className={`${stripValue} flex flex-wrap items-baseline gap-x-2`}>
            <span className="tabular-nums">{facts.startWork ?? m.none}</span>
            {facts.tenure && (
              <small className="text-xs font-normal text-gray-600">
                {facts.tenure}
              </small>
            )}
          </dd>
        </div>
      </dl>

      <AvatarCropModal
        image={picked}
        saving={busy === "save"}
        error={saveError}
        onCancel={closeCrop}
        onDone={(picture) => void save(picture)}
      />
    </Panel>
  );
}
