import { currentPrayer } from '@/lib/currentPrayer';
import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Card, CardContent } from '@/components/ui/card';
import { Calendar, Book, Clock, Heart, Headphones, Loader2 } from 'lucide-react';
import { usePublicPrayerTimes } from '@/context/PrayerTimesContext';
import MosqueSymbol from '@/components/icons/MosqueSymbol';

const religiousServices = [
  {
    icon: <MosqueSymbol className="h-10 w-10 text-primary" />,
    title: 'Daily Prayers',
    description:
      'Five daily prayers in congregation led by our qualified Imams. Join us for spiritual connection and community bonding.',
  },
  {
    icon: <Calendar className="h-10 w-10 text-primary" />,
    title: 'Friday Sermons',
    description:
      'Weekly Jummah prayers with inspiring khutbahs addressing contemporary issues and Islamic guidance.',
  },
  {
    icon: <Book className="h-10 w-10 text-primary" />,
    title: 'Quran Recitation',
    description:
      'Regular Quran recitation sessions with proper tajweed rules and reflection on meanings.',
  },
  {
    icon: <Heart className="h-10 w-10 text-primary" />,
    title: 'Nikah enquiries',
    description: 'Ask about the Nikah process or request a preferred date for the team to review.',
    to: '/services/nikah',
  },
  {
    icon: <Heart className="h-10 w-10 text-primary" />,
    title: 'Funeral support',
    description:
      'Send the essential details privately so a member of the centre team can contact you.',
    to: '/funerals',
  },
  {
    icon: <Clock className="h-10 w-10 text-primary" />,
    title: 'Ramadan Services',
    description:
      'Special taraweeh prayers, iftar gatherings, and spiritual programs during the holy month.',
  },
  {
    icon: <Heart className="h-10 w-10 text-primary" />,
    title: 'Eid Celebrations',
    description: 'Festive Eid prayers and community celebrations for Eid-ul-Fitr and Eid-ul-Adha.',
  },
  {
    icon: <Headphones className="h-10 w-10 text-primary" />,
    title: 'Speak with the Imam',
    description:
      'Ask about a conversation for religious or family questions. The team will confirm availability.',
    to: '/forms/imam-enquiry',
  },
];

const PrayerTimeRow = ({ label, begins, jamaah, current }) => (
  <tr
    aria-current={current ? 'time' : undefined}
    className={`jic-service-prayer border-b border-gray-200 dark:border-gray-700 transition-colors ${current ? 'is-current' : ''}`}
  >
    <td className="p-3 font-medium">{label}</td>
    <td className="p-3">{begins || 'N/A'}</td>
    <td className="p-3">
      <strong className="jic-prayer-jamaah">{jamaah || 'N/A'}</strong>
    </td>
  </tr>
);

const ReligiousServicesTab = () => {
  const { todaysTimes, currentDate, isLoadingPrayerTimes } = usePublicPrayerTimes();
  const current = currentPrayer(todaysTimes, currentDate);

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {religiousServices.map((service, index) => {
          const card = (
            <Card className="h-full hover:shadow-lg transition-all">
              <CardContent className="pt-6 flex flex-col items-center text-center">
                <div className="mb-4 p-3 rounded-full bg-primary/10">{service.icon}</div>
                <h3 className="text-xl font-bold mb-2">{service.title}</h3>
                <p className="text-gray-600 dark:text-gray-300">{service.description}</p>
                {service.to && (
                  <span className="mt-4 font-semibold text-primary">
                    {service.to.startsWith('/forms/') ? 'Send an enquiry' : 'View the service'} →
                  </span>
                )}
              </CardContent>
            </Card>
          );
          return (
            <motion.div
              key={service.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.08 }}
            >
              {service.to ? (
                <Link to={service.to} className="block h-full" aria-label={`Open ${service.title}`}>
                  {card}
                </Link>
              ) : (
                card
              )}
            </motion.div>
          );
        })}
      </div>

      <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-6 mt-8">
        <h3 className="text-2xl font-bold mb-4 text-center text-gray-900 dark:text-white">
          Today's Prayer Schedule
        </h3>
        {isLoadingPrayerTimes ? (
          <div className="flex justify-center items-center h-40">
            <Loader2 className="h-12 w-12 animate-spin text-primary" />
          </div>
        ) : todaysTimes ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-gray-900 dark:text-gray-100">
              <thead>
                <tr className="bg-primary text-white">
                  <th className="p-3 text-left text-sm sm:text-base">Prayer</th>
                  <th className="p-3 text-left text-sm sm:text-base">Begins</th>
                  <th className="p-3 text-left text-sm sm:text-base">Jama'ah</th>
                </tr>
              </thead>
              <tbody>
                <PrayerTimeRow
                  label="Fajr"
                  current={current?.name === 'Fajr'}
                  begins={todaysTimes.fajr}
                  jamaah={todaysTimes.jamaah_fajr}
                />
                <PrayerTimeRow
                  label="Dhuhr"
                  current={current?.name === 'Dhuhr'}
                  begins={todaysTimes.dhuhr}
                  jamaah={todaysTimes.jamaah_dhuhr}
                />
                <PrayerTimeRow
                  label="Asr"
                  current={current?.name === 'Asr'}
                  begins={todaysTimes.asr}
                  jamaah={todaysTimes.jamaah_asr}
                />
                <PrayerTimeRow
                  label="Maghrib"
                  current={current?.name === 'Maghrib'}
                  begins={todaysTimes.maghrib}
                  jamaah={todaysTimes.jamaah_maghrib}
                />
                <PrayerTimeRow
                  label="Isha"
                  current={current?.name === 'Isha'}
                  begins={todaysTimes.isha}
                  jamaah={todaysTimes.jamaah_isha}
                />
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-center text-gray-600 dark:text-gray-300 py-8">
            Today's prayer times are not available. Please check the full schedule or contact us.
          </p>
        )}
        <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-4 text-center">
          Prayer times are subject to change. Please check our{' '}
          <a href="/prayer-times" className="text-primary hover:underline">
            Prayer Times page
          </a>{' '}
          for the most up-to-date schedule.
        </p>
      </div>
    </>
  );
};

export default ReligiousServicesTab;
