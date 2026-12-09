import type { JSX } from "solid-js";

export default function SkeletonRow(): JSX.Element {
  const widthPct = (40 + Math.random() * 30) | 0;
  return (
    <tr class="fm-row">
      <td class="fm-td fm-td-check">
        <div class="fm-skel" style="width:14px;height:14px;border-radius:3px" />
      </td>
      <td class="fm-td fm-td-name">
        <div style="display:flex;align-items:center;gap:10px">
          <div class="fm-skel" style="width:16px;height:16px;border-radius:3px;flex-shrink:0" />
          <div class="fm-skel" style={`width:${widthPct}%;height:13px`} />
        </div>
      </td>
      <td class="fm-td">
        <div class="fm-skel" style="width:50px;height:13px" />
      </td>
      <td class="fm-td">
        <div class="fm-skel" style="width:80px;height:13px" />
      </td>
      <td class="fm-td">
        <div class="fm-skel" style="width:55px;height:13px" />
      </td>
    </tr>
  );
}
