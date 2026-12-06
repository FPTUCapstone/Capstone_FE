import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PartialRefundProposalPage } from "./PartialRefundProposalPage";
import { partialRefundMessages } from "../resources/partialRefundMessages";

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  useWebSession: vi.fn(),
  router: {} as { replace: ReturnType<typeof vi.fn> },
}));

mocks.router.replace = mocks.replace;

vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
}));

vi.mock("@/features/auth/session/useWebSession", () => ({
  useWebSession: mocks.useWebSession,
}));
vi.mock("../staff-review/PartyStaffReviewPanel", () => ({ PartyStaffReviewPanel: () => null }));

const GET_URL = "/api/v1/traveler/complaints/501/partial-refund-proposal";
const POST_URL = `${GET_URL}/response`;

const openProposal = {
  complaintId: 501,
  bookingId: 301,
  bookingCode: "BK-UC75",
  proposedAmount: 500000,
  responseDeadlineUtc: "2026-11-09T03:00:00Z",
  status: "AwaitingTravelerResponse",
  canRespond: true,
  round: 1,
  canCounterOffer: true,
  refundableAmount: 1000000,
};

const finalProposal = {
  ...openProposal,
  round: 2,
  canCounterOffer: false,
  canDeclineFinally: true,
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function stubFetch(...responses: Response[]) {
  const fetchMock = vi.fn();
  for (const response of responses) fetchMock.mockResolvedValueOnce(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function renderLoaded() {
  render(<PartialRefundProposalPage complaintId="501" />);
  await waitFor(() => expect(screen.getByText("BK-UC75")).toBeDefined());
}

function postedDecision(fetchMock: ReturnType<typeof vi.fn>) {
  const call = fetchMock.mock.calls.find(([url]) => url === POST_URL);
  return call ? JSON.parse(call[1].body).decision : undefined;
}

describe("PartialRefundProposalPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useWebSession.mockReturnValue({ status: "authenticated" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps a final refusal open for Staff review without implying a refund was accepted", async () => {
    stubFetch(jsonResponse({ ...finalProposal, status: "AwaitingStaffReview", canRespond: false }));
    render(<PartialRefundProposalPage complaintId="501" />);
    expect(await screen.findByText("Chờ nhân viên xem xét")).toBeDefined();
    expect(screen.queryByText(partialRefundMessages.MSG165)).toBeNull();
    expect(screen.queryByRole("button", { name: /Chấp nhận mức hoàn/ })).toBeNull();
  });

  it("shows the proposed amount, refundable percentage, and deadline in Vietnam time", async () => {
    const fetchMock = stubFetch(jsonResponse(openProposal));

    await renderLoaded();

    expect(screen.getAllByText(/500[.,]000/).length).toBeGreaterThan(0);
    expect(screen.getByText("50% mức hoàn tối đa")).toBeDefined();
    // 03:00 UTC is 10:00 in Asia/Ho_Chi_Minh.
    expect(screen.getByText(/10:00.*09\/11\/2026|09\/11\/2026.*10:00/)).toBeDefined();
    expect(screen.getByRole("button", { name: /Chấp nhận mức hoàn/ })).toBeDefined();
    expect(screen.getByRole("button", { name: "Gửi đề xuất mức khác" })).toBeDefined();
    expect(fetchMock).toHaveBeenCalledWith(
      GET_URL,
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("accepts after confirmation and shows MSG164 and refund progress link", async () => {
    const fetchMock = stubFetch(
      jsonResponse(openProposal),
      jsonResponse({
        complaintId: 501,
        status: "Approved",
        approvedAmount: 500000,
        respondedAtUtc: "2026-11-07T03:00:00Z",
      }),
    );
    await renderLoaded();

    fireEvent.click(screen.getByRole("button", { name: /Chấp nhận mức hoàn/ }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận chấp nhận" }));

    await waitFor(() =>
      expect(screen.getByText(partialRefundMessages.MSG164)).toBeDefined(),
    );
    expect(postedDecision(fetchMock)).toBe("Accept");
    expect(screen.getByText("Đã duyệt hoàn tiền")).toBeDefined();
    expect(screen.getByRole("link", { name: "Theo dõi tiến trình hoàn tiền" }).getAttribute("href")).toBe(
      "/bookings/301/refund",
    );
    expect(screen.queryByRole("button", { name: /Chấp nhận mức hoàn/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Gửi đề xuất mức khác" })).toBeNull();
  });

  it("fills quick percentage preset chips and sends a counter-offer transitioning to reconsideration", async () => {
    const fetchMock = stubFetch(
      jsonResponse(openProposal),
      jsonResponse({ complaintId: 501, status: "AwaitingOperatorReconsideration" }),
    );
    await renderLoaded();

    fireEvent.click(screen.getByRole("button", { name: /75%/ }));
    expect((screen.getByLabelText("Số tiền mong muốn (VND)") as HTMLInputElement).value).toBe("750000");

    fireEvent.change(screen.getByLabelText("Lý do đề xuất mức này"), {
      target: { value: "Mức hoàn 50% chưa bù đủ chi phí vé đã mất." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Gửi đề xuất mức khác" }));

    await waitFor(() => expect(screen.getByText(partialRefundMessages.MSG164)).toBeDefined());
    const call = fetchMock.mock.calls.find(([url]) => url === POST_URL);
    expect(call).toBeDefined();
    expect(JSON.parse(call![1].body)).toEqual({
      decision: "CounterOffer",
      reason: "Mức hoàn 50% chưa bù đủ chi phí vé đã mất.",
      requestedAmount: 750000,
    });
    expect(screen.getByText("Chờ đơn vị tổ chức tour xem xét lại")).toBeDefined();
    expect(screen.getByText("Phản đề xuất bạn đã gửi (Vòng 1)")).toBeDefined();
    expect(screen.queryByText(partialRefundMessages.MSG165)).toBeNull();
  });

  it("renders AwaitingOperatorReconsideration cleanly on reload without MSG165", async () => {
    stubFetch(
      jsonResponse({
        ...openProposal,
        status: "AwaitingOperatorReconsideration",
        canRespond: false,
        canCounterOffer: false,
      }),
    );

    await renderLoaded();

    expect(screen.getByText("Chờ đơn vị tổ chức tour xem xét lại")).toBeDefined();
    expect(screen.queryByText("Đã đóng")).toBeNull();
    expect(screen.queryByText(partialRefundMessages.MSG165)).toBeNull();
  });

  it("records nothing when the traveler backs out of the acceptance confirmation", async () => {
    const fetchMock = stubFetch(jsonResponse(openProposal));
    await renderLoaded();

    fireEvent.click(screen.getByRole("button", { name: /Chấp nhận mức hoàn/ }));
    fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(postedDecision(fetchMock)).toBeUndefined();
  });

  it("moves focus into the dialog, closes it with Escape and returns focus", async () => {
    const fetchMock = stubFetch(jsonResponse(openProposal));
    await renderLoaded();
    const accept = screen.getByRole("button", { name: /Chấp nhận mức hoàn/ });
    accept.focus();

    fireEvent.click(accept);

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Quay lại" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /Chấp nhận mức hoàn/ }));
    expect(postedDecision(fetchMock)).toBeUndefined();
  });

  it("keeps Tab inside the dialog", async () => {
    stubFetch(jsonResponse(openProposal));
    await renderLoaded();
    fireEvent.click(screen.getByRole("button", { name: /Chấp nhận mức hoàn/ }));
    const confirm = screen.getByRole("button", { name: "Xác nhận chấp nhận" });
    confirm.focus();

    fireEvent.keyDown(document, { key: "Tab" });

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Quay lại" }));
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(confirm);
  });

  it("ignores Escape while the answer is being sent", async () => {
    let finish: (value: Response) => void = () => {};
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse(openProposal))
      .mockReturnValueOnce(new Promise<Response>((resolve) => { finish = resolve; }));
    vi.stubGlobal("fetch", fetchMock);
    await renderLoaded();
    fireEvent.click(screen.getByRole("button", { name: /Chấp nhận mức hoàn/ }));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận chấp nhận" }));

    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.getByRole("dialog")).toBeDefined();
    finish(
      jsonResponse({
        complaintId: 501,
        status: "Approved",
        approvedAmount: 500000,
        respondedAtUtc: "2026-11-07T03:00:00Z",
      }),
    );
    await waitFor(() => expect(screen.getByText(partialRefundMessages.MSG164)).toBeDefined());
  });

  it("declines the final proposal with a required reason and shows the outcome", async () => {
    const fetchMock = stubFetch(
      jsonResponse(finalProposal),
      jsonResponse({
        complaintId: 501,
        status: "AwaitingStaffReview",
        approvedAmount: null,
        respondedAtUtc: "2026-11-07T03:00:00Z",
      }),
    );
    await renderLoaded();

    fireEvent.change(screen.getByLabelText("Lý do từ chối đề xuất cuối"), {
      target: { value: "Mức hoàn cuối cùng vẫn chưa tương xứng." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Từ chối & chuyển nhân viên xem xét" }));

    await waitFor(() =>
      expect(screen.getByText(partialRefundMessages.MSG164)).toBeDefined(),
    );
    expect(postedDecision(fetchMock)).toBe("Decline");
    expect(screen.getByText("Chờ nhân viên xem xét")).toBeDefined();
  });

  it("shows overdue badge and MSG165 when the 72h window has closed", async () => {
    stubFetch(jsonResponse({ ...openProposal, canRespond: false, canCounterOffer: false }));

    await renderLoaded();

    expect(screen.getByText("Quá hạn phản hồi")).toBeDefined();
    expect(screen.getByText(partialRefundMessages.MSG165)).toBeDefined();
    expect(screen.queryByRole("button", { name: /Chấp nhận mức hoàn/ })).toBeNull();
  });

  it("shows explicit Expired badge for Expired status", async () => {
    stubFetch(jsonResponse({ ...openProposal, status: "Expired", canRespond: false }));

    await renderLoaded();

    expect(screen.getByText("Đã hết hạn")).toBeDefined();
    expect(screen.getByText(partialRefundMessages.MSG165)).toBeDefined();
  });

  it("shows MSG165 and reloads the proposal when the answer arrives too late", async () => {
    const fetchMock = stubFetch(
      jsonResponse(openProposal),
      jsonResponse({ errorCode: "complaint.partial_refund.response_closed" }, 409),
      jsonResponse({ ...openProposal, status: "Declined", canRespond: false }),
    );
    await renderLoaded();

    fireEvent.click(screen.getByRole("button", { name: /Chấp nhận mức hoàn/ }));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận chấp nhận" }));

    await waitFor(() => expect(screen.getByText("Đã từ chối")).toBeDefined());
    expect(screen.getByText(partialRefundMessages.MSG165)).toBeDefined();
    expect(screen.queryByRole("button", { name: /Chấp nhận mức hoàn/ })).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("keeps the proposal open and shows MSG127 when recording fails", async () => {
    stubFetch(
      jsonResponse(finalProposal),
      jsonResponse({ errorCode: "PARTIAL_REFUND_UNAVAILABLE" }, 503),
    );
    await renderLoaded();

    fireEvent.change(screen.getByLabelText("Lý do từ chối đề xuất cuối"), {
      target: { value: "Mức đề xuất vẫn chưa thỏa đáng." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Từ chối & chuyển nhân viên xem xét" }));

    await waitFor(() =>
      expect(screen.getByText(partialRefundMessages.MSG127)).toBeDefined(),
    );
    expect(screen.getByRole("button", { name: "Từ chối & chuyển nhân viên xem xét" })).toBeDefined();
    expect(screen.getByText("Chờ phản hồi (Vòng 2 — Đề xuất cuối)")).toBeDefined();
  });

  it("shows MSG126 when the booking belongs to another traveler", async () => {
    stubFetch(
      jsonResponse({ errorCode: "complaint.partial_refund.forbidden" }, 403),
    );

    render(<PartialRefundProposalPage complaintId="501" />);

    await waitFor(() =>
      expect(screen.getByText(partialRefundMessages.MSG126)).toBeDefined(),
    );
    expect(screen.queryByRole("button", { name: /Chấp nhận mức hoàn/ })).toBeNull();
  });

  it("explains when no proposal exists for the complaint", async () => {
    stubFetch(jsonResponse({ errorCode: "complaint.not_found" }, 404));

    render(<PartialRefundProposalPage complaintId="501" />);

    await waitFor(() =>
      expect(screen.getByText(partialRefundMessages.notFound)).toBeDefined(),
    );
  });

  it("starts fresh when the page moves to another complaint", async () => {
    const fetchMock = stubFetch(
      jsonResponse(openProposal),
      jsonResponse({
        complaintId: 501,
        status: "Approved",
        approvedAmount: 500000,
        respondedAtUtc: "2026-11-07T03:00:00Z",
      }),
      jsonResponse({ ...openProposal, complaintId: 502, bookingCode: "BK-OTHER" }),
    );
    const { rerender } = render(<PartialRefundProposalPage complaintId="501" />);
    await waitFor(() => expect(screen.getByText("BK-UC75")).toBeDefined());
    fireEvent.click(screen.getByRole("button", { name: /Chấp nhận mức hoàn/ }));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận chấp nhận" }));
    await waitFor(() =>
      expect(screen.getByText(partialRefundMessages.MSG164)).toBeDefined(),
    );

    rerender(<PartialRefundProposalPage complaintId="502" />);

    await waitFor(() => expect(screen.getByText("BK-OTHER")).toBeDefined());
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/v1/traveler/complaints/502/partial-refund-proposal",
      expect.anything(),
    );
    expect(screen.queryByText(partialRefundMessages.MSG164)).toBeNull();
    expect(screen.getByRole("button", { name: /Chấp nhận mức hoàn/ })).toBeDefined();
  });

  it("sends signed-out visitors to sign-in and back", async () => {
    mocks.useWebSession.mockReturnValue({ status: "unauthenticated" });
    const fetchMock = stubFetch();

    render(<PartialRefundProposalPage complaintId="501" />);

    await waitFor(() =>
      expect(mocks.replace).toHaveBeenCalledWith(
        `/sign-in?returnUrl=${encodeURIComponent("/account/complaints/501/partial-refund-proposal")}`,
      ),
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
