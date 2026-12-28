import { describe, it, expect } from 'vitest'
import {
  isOnlinePaymentPending,
  canJoinAppointmentVideo,
  isAppointmentActive
} from './careAppointmentUtils'

const futureDate = '2099-12-31'

describe('careAppointmentUtils payment gating', () => {
  it('treats pending/failed online payments as payment pending', () => {
    expect(isOnlinePaymentPending({ payment_method: 'cashfree', payment_status: 'pending' })).toBe(true)
    expect(isOnlinePaymentPending({ payment_method: 'razorpay', payment_status: 'pending' })).toBe(true)
    expect(isOnlinePaymentPending({ payment_method: 'cashfree', payment_status: 'failed' })).toBe(true)
    expect(isOnlinePaymentPending({ payment_method: 'cashfree', payment_status: null })).toBe(true)
  })

  it('treats paid online and pay-at-clinic appointments as settled/allowed', () => {
    expect(isOnlinePaymentPending({ payment_method: 'cashfree', payment_status: 'paid' })).toBe(false)
    expect(isOnlinePaymentPending({ payment_method: 'razorpay', payment_status: 'captured' })).toBe(false)
    expect(isOnlinePaymentPending({ payment_method: 'pay_at_clinic', payment_status: 'pay_at_clinic' })).toBe(false)
    expect(isOnlinePaymentPending({ payment_method: 'pay_at_clinic', payment_status: 'collected_at_clinic' })).toBe(false)
  })

  it('blocks joining video consultation when online payment is pending', () => {
    const unpaidVideoApt = {
      consultation_type: 'teleconsult',
      status: 'booked',
      payment_method: 'cashfree',
      payment_status: 'pending',
      appointment_date: futureDate,
      time_slot: 'Night Video (08:30 PM - 10:00 PM)'
    }
    expect(canJoinAppointmentVideo(unpaidVideoApt)).toBe(false)
    expect(isAppointmentActive(unpaidVideoApt)).toBe(false)
  })

  it('allows joining video consultation once online payment is paid', () => {
    const paidVideoApt = {
      consultation_type: 'teleconsult',
      status: 'booked',
      payment_method: 'cashfree',
      payment_status: 'paid',
      appointment_date: futureDate,
      time_slot: 'Night Video (08:30 PM - 10:00 PM)'
    }
    expect(canJoinAppointmentVideo(paidVideoApt)).toBe(true)
    expect(isAppointmentActive(paidVideoApt)).toBe(true)
  })

  it('blocks joining video for cancelled or clinic-visit appointments', () => {
    expect(canJoinAppointmentVideo({
      consultation_type: 'teleconsult',
      status: 'cancelled',
      payment_method: 'cashfree',
      payment_status: 'paid',
      appointment_date: futureDate
    })).toBe(false)

    expect(canJoinAppointmentVideo({
      consultation_type: 'clinic_visit',
      status: 'booked',
      payment_method: 'pay_at_clinic',
      payment_status: 'pay_at_clinic',
      appointment_date: futureDate
    })).toBe(false)
  })
})

