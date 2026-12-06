import type { Metadata } from 'next';
import { PostTripComplaintPage } from '@/features/complaints/submit/components/PostTripComplaintPage';

export const metadata: Metadata = { title: 'Gửi khiếu nại sau chuyến đi | TripMate', description: 'Gửi khiếu nại về đơn đặt tour TripMate đã hoàn thành.' };
export default async function ComplaintPage({ params }: { params: Promise<{ id: string }> }) { return <PostTripComplaintPage bookingId={(await params).id} />; }
